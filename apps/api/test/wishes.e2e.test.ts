import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  toBuyerPrice,
  type Json,
  MAX_SAVED_EVENTS,
  MAX_TICKET_WAITS,
  type WishedEvents,
  type Wishes,
} from '@kataar/shared';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { publishedEvent, standingClub } from '@test/fixtures.js';
import {
  Client,
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  signInWithCode,
  type TestApp,
  uniqueEmail,
} from '@test/support.js';

const HOUR_MS = 60 * 60 * 1000;

describe('what a person keeps for later (e2e)', () => {
  let t: TestApp;
  let organizer: Organizer;

  beforeAll(async () => {
    // The limit of an address is out of the way, the one of a person counts
    t = await createTestApp([], { RATE_LIMIT_PER_MINUTE: 1_000_000 });
    organizer = await createOrganizer(t, 'wishes');
  });

  afterAll(() => t.app.close());

  const person = () => signInWithCode(t, uniqueEmail('later'));
  const wishes = async (client: Client) =>
    (await client.request('GET', '/v1/account/wishes')).json<Json<Wishes>>();
  const kept = async (client: Client) =>
    (await client.request('GET', '/v1/account/wishes/events')).json<Json<WishedEvents>>().events;
  const save = (client: Client, eventId: string) =>
    client.request('PUT', `/v1/account/saved/${eventId}`);
  const inHours = (hours: number) =>
    new Date(t.clock.now().getTime() + hours * HOUR_MS).toISOString();
  const show = async (event: Record<string, unknown> = {}, capacity = 2) =>
    (await publishedEvent(organizer.api, standingClub(capacity), event, 0)).event.id;
  const userIdOf = async (client: Client) =>
    (await client.request('GET', '/v1/auth/get-session')).json<{ user: { id: string } }>().user.id;
  /** Events that are only there to be many. */
  const many = async (count: number): Promise<string[]> => {
    const [like] = await ownerQuery<{ org_id: string; venue_id: string }>(
      'select org_id, venue_id from events where id = $1',
      [await show()],
    );
    const made = await ownerQuery<{ id: string }>(
      `insert into events (org_id, venue_id, name, starts_at, hold_ttl_seconds, max_tickets_per_hold, status)
       select $1, $2, 'One of many', $3, 60, 1, 'on_sale' from generate_series(1, $4::int) returning id`,
      [like!.org_id, like!.venue_id, inHours(1_000), count],
    );
    return made.map(({ id }) => id);
  };

  describe('saved events', () => {
    it('are kept until they are taken off, however often it is pressed, and the next one stands first', async () => {
      const me = await person();
      const [later, sooner] = [
        await show({ name: 'Later', startsAt: inHours(48) }),
        await show({ name: 'Sooner', startsAt: inHours(24) }),
      ];
      expect(await wishes(me)).toEqual({ saved: [], waits: [] });
      for (const id of [later, sooner, later]) {
        expect((await save(me, id)).statusCode).toBe(204);
      }
      expect((await wishes(me)).saved.toSorted()).toEqual([later, sooner].toSorted());
      expect(await kept(me)).toMatchObject([
        {
          id: sooner,
          name: 'Sooner',
          status: 'on_sale',
          left: 'many',
          series: null,
          saved: true,
          waits: false,
          store: { slug: organizer.slug },
          cheapest: { priceMinor: 0, currency: 'INR' },
        },
        { id: later, name: 'Later' },
      ]);

      for (let i = 0; i < 2; i++) {
        expect((await me.request('DELETE', `/v1/account/saved/${sooner}`)).statusCode).toBe(204);
      }
      expect((await kept(me)).map(({ id }) => id)).toEqual([later]);
    });

    it('belong to whoever saved them, and to nobody who is signed out', async () => {
      const [me, someoneElse] = [await person(), await person()];
      const id = await show();
      await save(me, id);
      expect(await wishes(someoneElse)).toEqual({ saved: [], waits: [] });
      await someoneElse.request('DELETE', `/v1/account/saved/${id}`);
      expect((await wishes(me)).saved).toEqual([id]);

      const nobody = new Client(t.http);
      for (const [method, path] of [
        ['GET', 'wishes'],
        ['GET', 'wishes/events'],
        ['PUT', `saved/${id}`],
        ['DELETE', `saved/${id}`],
      ] as const) {
        expect((await nobody.request(method, `/v1/account/${path}`)).statusCode).toBe(401);
      }
    });

    it('leave by themselves once they are over', async () => {
      const me = await person();
      const [tonight, days] = [
        await show({ startsAt: inHours(2) }),
        await show({ startsAt: inHours(1), endsAt: inHours(40) }),
      ];
      await save(me, tonight);
      await save(me, days);
      t.clock.advance(3 * 60 * 60);
      expect((await kept(me)).map(({ id }) => id)).toEqual([days]);
      expect((await save(me, tonight)).json()).toMatchObject({
        statusCode: 409,
        code: 'wish.over',
      });
    });

    it('stay while sales are closed, and say so', async () => {
      const me = await person();
      const id = await show();
      await save(me, id);
      await organizer.api('POST', `/v1/events/${id}/close`);
      expect(await kept(me)).toMatchObject([{ id, status: 'closed', cancelled: false }]);
    });

    it('stay when they are cancelled, and say so', async () => {
      const me = await person();
      const id = await show();
      await save(me, id);
      expect((await organizer.owner.request('POST', `/v1/events/${id}/cancel`)).statusCode).toBe(
        202,
      );
      expect(await kept(me)).toMatchObject([{ id, status: 'closed', cancelled: true }]);
    });

    it('are events that anybody can see', async () => {
      const me = await person();
      const { venue } = await publishedEvent(organizer.api, standingClub(2));
      const draft = await organizer.api('POST', '/v1/events', {
        venueId: venue.id,
        name: 'A secret',
        startsAt: inHours(24),
        ticketTypes: [
          { name: 'Floor', priceMinor: 0, currency: 'INR', sectionIds: [venue.sections[0]!.id] },
        ],
      });
      expect(draft.statusCode).toBe(201);
      for (const id of [draft.json<{ id: string }>().id, randomUUID()]) {
        expect((await save(me, id)).statusCode).toBe(404);
      }
      expect((await save(me, 'all')).statusCode).toBe(400);
    });

    it('are one date of a series, and not all of them', async () => {
      const me = await person();
      const venue = (await organizer.api('POST', '/v1/venues', standingClub(2))).json<{
        id: string;
        sections: { id: string }[];
      }>();
      const made = await organizer.api('POST', '/v1/events', {
        venueId: venue.id,
        name: 'Weekly',
        startsAt: inHours(24),
        moreDates: [{ startsAt: inHours(48) }],
        ticketTypes: [
          { name: 'Floor', priceMinor: 0, currency: 'INR', sectionIds: [venue.sections[0]!.id] },
        ],
      });
      const first = made.json<{ id: string }>().id;
      expect(
        (await organizer.api('POST', `/v1/events/${first}/publish?dates=coming`)).statusCode,
      ).toBe(200);
      const [, second] = (await organizer.api('GET', `/v1/events/${first}/dates`)).json<{
        shows: { id: string }[];
      }>().shows;
      await save(me, second!.id);
      expect(await kept(me)).toMatchObject([{ id: second!.id, series: null }]);
    });

    it('have a limit, for which those that are over do not count, and two at once do not pass it', async () => {
      const me = await person();
      const ids = await many(MAX_SAVED_EVENTS + 2);
      await ownerQuery(
        'insert into saved_events (user_id, event_id, saved_at) select $1, id, now() from unnest($2::uuid[]) id',
        [await userIdOf(me), ids.slice(0, MAX_SAVED_EVENTS - 1)],
      );
      const answers = await Promise.all(ids.slice(-2).map((id) => save(me, id)));
      expect(answers.map(({ statusCode }) => statusCode).toSorted()).toEqual([204, 409]);
      expect(answers.find(({ statusCode }) => statusCode === 409)!.json()).toMatchObject({
        code: 'wish.too_many',
        message: expect.stringContaining(String(MAX_SAVED_EVENTS)),
      });
      expect((await wishes(me)).saved).toHaveLength(MAX_SAVED_EVENTS);
      // Once more for one that is there already is no new one
      expect((await save(me, ids[0]!)).statusCode).toBe(204);

      await ownerQuery('update events set starts_at = $2 where id = $1', [ids[0], inHours(-1)]);
      const refused = ids.slice(-2)[answers.findIndex(({ statusCode }) => statusCode === 409)]!;
      expect((await save(me, refused)).statusCode).toBe(204);
      expect((await wishes(me)).saved).toHaveLength(MAX_SAVED_EVENTS);
    });
  });

  describe('waiting for places of a sold out event', () => {
    const wait = (client: Client, eventId: string) =>
      client.request('PUT', `/v1/account/waits/${eventId}`);
    const soldOut = async (event: Record<string, unknown> = {}, buyer?: Client) => {
      const { event: made, venue } = await publishedEvent(organizer.api, standingClub(2), event, 0);
      const places = (quantity: number) => ({
        generalAdmission: [{ sectionId: venue.sections[0]!.id, quantity }],
      });
      if (buyer) {
        const held = await buyer.request(
          'POST',
          `/v1/store/${organizer.slug}/events/${made.id}/holds`,
          { body: places(1) },
        );
        expect(
          (
            await buyer.request(
              'POST',
              `/v1/store/${organizer.slug}/holds/${held.json<{ id: string }>().id}/claim`,
            )
          ).statusCode,
        ).toBeLessThan(300);
      }
      const hold = await organizer.api(
        'POST',
        `/v1/events/${made.id}/holds`,
        places(buyer ? 1 : 2),
      );
      expect(hold.statusCode).toBe(201);
      return made.id;
    };
    const stop = (client: Client, eventId: string) =>
      client.request('DELETE', `/v1/account/waits/${eventId}`);
    const waiting = async (eventId: string) =>
      (await organizer.api('GET', `/v1/events/${eventId}/sales`)).json<{ waiting: number }>()
        .waiting;
    /** So many more people wait for it. */
    const crowd = (eventId: string, count: number) =>
      ownerQuery(
        `with people as (insert into "user" (name, email, email_verified) select 'Waits', gen_random_uuid() || '@example.com', true from generate_series(1, $2::int) returning id)
         insert into ticket_waits (org_id, event_id, user_id, asked_at) select events.org_id, events.id, people.id, now() from events, people where events.id = $1`,
        [eventId, count],
      );
    it('is asked once however often it is pressed, stands with what they saved, and stops', async () => {
      const me = await person();
      const id = await soldOut();
      for (let i = 0; i < 2; i++) {
        expect((await wait(me, id)).statusCode).toBe(204);
      }
      expect(await wishes(me)).toEqual({ saved: [], waits: [id] });
      expect(await kept(me)).toMatchObject([{ id, left: 'none', saved: false, waits: true }]);
      const someoneElse = await person();
      await someoneElse.request('DELETE', `/v1/account/waits/${id}`);
      expect((await wishes(me)).waits).toEqual([id]);
      for (let i = 0; i < 2; i++) {
        expect((await stop(me, id)).statusCode).toBe(204);
      }
      expect((await wishes(me)).waits).toEqual([]);
      for (const method of ['PUT', 'DELETE'] as const) {
        expect(
          (await new Client(t.http).request(method, `/v1/account/waits/${id}`)).statusCode,
        ).toBe(401);
      }
    });

    it('is refused where there is nothing to wait for, with the reason', async () => {
      const me = await person();
      const closed = await soldOut();
      await organizer.api('POST', `/v1/events/${closed}/close`);
      const over = await soldOut({ startsAt: inHours(1) });
      const free = await show();
      const ahead = await show({ startsAt: inHours(48), salesOpenAt: inHours(24) });
      const refused = async (id: string) => {
        const answer = await wait(me, id);
        return [answer.statusCode, answer.json<{ code?: string }>().code];
      };
      expect(await refused(free)).toEqual([409, 'wait.has_places']);
      expect(await refused(ahead)).toEqual([409, 'wait.not_selling']);
      expect(await refused(closed)).toEqual([409, 'wait.not_selling']);
      expect(await refused(randomUUID())).toEqual([404, undefined]);
      t.clock.advance(2 * 60 * 60);
      expect(await refused(over)).toEqual([409, 'wish.over']);
      expect((await wishes(me)).waits).toEqual([]);
    });

    it('is refused while only a batch is gone, because the event is not sold out', async () => {
      const me = await person();
      const opensAt = inHours(24);
      const { venue } = await publishedEvent(organizer.api, standingClub(100));
      const batches = [
        { name: 'Early bird', priceMinor: 100, quantity: 1 },
        { name: 'Regular', priceMinor: 200, opensAt },
      ];
      const made = await organizer.api('POST', '/v1/events', {
        venueId: venue.id,
        name: 'In batches',
        startsAt: inHours(48),
        ticketTypes: [
          {
            name: 'Floor',
            priceMinor: 200,
            currency: 'INR',
            sectionIds: [venue.sections[0]!.id],
            batches,
          },
        ],
      });
      const { id } = made.json<{ id: string }>();
      await organizer.api('POST', `/v1/events/${id}/publish`);
      await organizer.api('POST', `/v1/events/${id}/holds`, {
        generalAdmission: [{ sectionId: venue.sections[0]!.id, quantity: 1 }],
      });
      expect((await wait(me, id)).json()).toMatchObject({
        statusCode: 409,
        code: 'wait.has_places',
      });
      await save(me, id);
      expect(await kept(me)).toMatchObject([
        {
          id,
          left: 'many',
          nextTicketsAt: opensAt,
          cheapest: { priceMinor: toBuyerPrice(200).priceMinor },
        },
      ]);
    });

    it('is counted for the organizer in fives, so that no number points at one person', async () => {
      const [id, other] = [await soldOut(), await soldOut()];
      const me = await person();
      await wait(me, id);
      await crowd(other, 9);
      const sales = await organizer.api('GET', `/v1/events/${id}/sales`);
      expect(sales.json()).toMatchObject({ waiting: 0 });
      expect(sales.body).not.toContain(await userIdOf(me));
      await crowd(id, 3);
      expect(await waiting(id)).toBe(0);
      await crowd(id, 1);
      expect([await waiting(id), await waiting(other)]).toEqual([5, 5]);
      // Whoever has stopped does not count
      await stop(me, id);
      expect(await waiting(id)).toBe(0);
    });

    it('is not for whoever has tickets already, and tells them so', async () => {
      const me = await person();
      const id = await soldOut({}, me);
      expect((await wait(me, id)).json()).toMatchObject({
        statusCode: 409,
        code: 'wait.has_tickets',
      });
      expect((await wishes(me)).waits).toEqual([]);
    });

    it('counts the places once for everybody who asks at the same moment, and not at all for whoever is on the list', async () => {
      const id = await soldOut();
      const people = await Promise.all(Array.from({ length: 10 }, person));
      const db = t.app.get(TenantDb);
      const [asPublic, withTenant] = [vi.spyOn(db, 'asPublic'), vi.spyOn(db, 'withTenant')];
      const counts = () =>
        withTenant.mock.calls.filter(([orgId]) => orgId === organizer.orgId).length;
      // The first count takes until all of them have looked the event up
      const { promise: allHere, resolve: goOn } = Promise.withResolvers<void>();
      withTenant.mockImplementation(async (orgId, fn) => {
        await allHere;
        return TenantDb.prototype.withTenant.call(db, orgId, fn) as never;
      });
      const answers = people.flatMap((one) => Array.from({ length: 5 }, () => wait(one, id)));
      await vi.waitFor(
        () =>
          expect(
            asPublic.mock.settledResults.filter(({ type }) => type === 'fulfilled'),
          ).toHaveLength(answers.length),
        20_000,
      );
      goOn();
      expect((await Promise.all(answers)).map(({ statusCode }) => statusCode)).toEqual(
        answers.map(() => 204),
      );
      expect(counts()).toBe(1);
      expect((await wait(people[0]!, id)).statusCode).toBe(204);
      expect(counts()).toBe(1);
      asPublic.mockRestore();
      withTenant.mockRestore();
    });

    it('can be asked for 30 times in a minute by one person', async () => {
      const [me, someoneElse] = [await person(), await person()];
      const id = await soldOut();
      for (let i = 0; i < 30; i++) {
        expect((await wait(me, id)).statusCode).toBe(204);
      }
      expect((await wait(me, id)).json()).toMatchObject({ statusCode: 429, code: 'rate_limited' });
      expect((await wait(someoneElse, id)).statusCode).toBe(204);
      // It never keeps anybody from stopping
      expect((await stop(me, id)).statusCode).toBe(204);
    });

    it('has a limit, which two at once do not pass', async () => {
      const me = await person();
      await ownerQuery(
        'insert into ticket_waits (org_id, user_id, event_id, asked_at) select org_id, $1, id, now() from events where id = any($2::uuid[])',
        [await userIdOf(me), await many(MAX_TICKET_WAITS - 1)],
      );
      const ids = [await soldOut(), await soldOut()];
      const answers = await Promise.all(ids.map((id) => wait(me, id)));
      expect(answers.map(({ statusCode }) => statusCode).toSorted()).toEqual([204, 409]);
      expect(answers.find(({ statusCode }) => statusCode === 409)!.json()).toMatchObject({
        code: 'wish.too_many',
      });
      // One that they have stopped makes room for another, and is one too many when they ask for it again
      const [first] = (await wishes(me)).waits;
      const [last] = ids.filter((_, i) => answers[i]!.statusCode === 409);
      await stop(me, first!);
      expect((await wait(me, last!)).statusCode).toBe(204);
      const [again] = ids.filter((id) => id !== last);
      await stop(me, again!);
      await ownerQuery(
        'insert into ticket_waits (org_id, user_id, event_id, asked_at) select org_id, $1, id, now() from events where id = $2',
        [await userIdOf(me), await soldOut()],
      );
      expect((await wait(me, again!)).json()).toMatchObject({ code: 'wish.too_many' });
    });

    it('stops with the code from a mail, for its one event and person, without signing in', async () => {
      const [me, someoneElse] = [await person(), await person()];
      const [id, other] = [await soldOut(), await soldOut()];
      for (const [client, eventId] of [
        [me, id],
        [me, other],
        [someoneElse, id],
      ] as const) {
        await wait(client, eventId);
      }
      const [mine] = await ownerQuery<{ stop_code: string }>(
        'select stop_code from ticket_waits where event_id = $1 and user_id = $2',
        [id, await userIdOf(me)],
      );
      const nobody = new Client(t.http);
      const stopWith = (code: unknown) =>
        nobody.request('POST', '/v1/account/waits/stop', { body: { code } });
      for (const code of [mine!.stop_code, mine!.stop_code, randomUUID()]) {
        expect((await stopWith(code)).statusCode).toBe(204);
      }
      expect((await wishes(me)).waits).toEqual([other]);
      expect((await wishes(someoneElse)).waits).toEqual([id]);
      expect((await stopWith('%')).statusCode).toBe(400);
    });
  });
});
