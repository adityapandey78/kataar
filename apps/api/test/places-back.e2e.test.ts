import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CLOCK, ClockModule } from '@/common/clock/clock.js';
import { DbModule } from '@/common/db/db.module.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MailModule } from '@/common/mail/mail.module.js';
import { MailService } from '@/common/mail/mail.service.js';
import { ConfigModule } from '@/config/config.module.js';
import { ENV } from '@/config/env.js';
import { BookingsService } from '@/modules/inventory/services/bookings.service.js';
import { MailContextLoader } from '@/worker/services/mail-context-loader.js';
import { MailSender } from '@/worker/services/mail-sender.js';
import { PlacesBack } from '@/worker/services/places-back.js';
import { eventually } from '@test/checkout-driver.js';
import { publishedEvent, standingClub, type VenueResponse } from '@test/fixtures.js';
import {
  type Client,
  createOrganizer,
  createTestApp,
  FlakyMail,
  type Organizer,
  ownerQuery,
  signInWithCode,
  type TestApp,
  testEnv,
  uniqueEmail,
} from '@test/support.js';

const MINUTE = 60;
const HALF_AN_HOUR = 30 * MINUTE;
const DAY = 24 * 60 * MINUTE;
/** Longer than the sender waits after a mail server has failed once. */
const NEXT_TRY = 6;
const SUBJECT = 'Tickets are back: Opening Night';

interface Waiter {
  email: string;
  client: Client;
}

describe('places that came back', () => {
  let t: TestApp;
  let organizer: Organizer;
  let workers: TestingModule[] = [];
  let sending: Promise<unknown> = Promise.resolve();
  const stopping = new AbortController();
  const mail = new FlakyMail();

  beforeAll(async () => {
    t = await createTestApp();
    organizer = await createOrganizer(t, 'back');
    // Without the part that starts everything: only the mails go out by themselves, and a look happens when a test looks
    const start = () =>
      Test.createTestingModule({
        imports: [ConfigModule, ClockModule, DbModule, MailModule],
        providers: [MailContextLoader, MailSender, PlacesBack],
      })
        .overrideProvider(ENV)
        .useValue(testEnv())
        .overrideProvider(CLOCK)
        .useValue(t.clock)
        .overrideProvider(MailService)
        .useValue(mail)
        .compile();
    // Two, since each person hears once also when several look
    workers = await Promise.all([start(), start()]);
    sending = Promise.all(workers.map((worker) => worker.get(MailSender).run(stopping.signal)));
  }, 60_000);

  afterAll(async () => {
    stopping.abort();
    await sending;
    await Promise.all([...workers, t?.app].map((app) => app?.close()));
  });

  const look = () =>
    Promise.all(workers.map((worker) => worker.get(PlacesBack).checkWaitedEvents()));
  /** Long enough for places to count as back, with a look at its beginning and its end. */
  const watch = async (seconds = 31) => {
    await look();
    t.clock.advance(seconds);
    await look();
    await quiet();
  };
  const queued = (eventId: string | null = null) =>
    ownerQuery(
      `select id from mail_queue where kind = 'waiter.places_back' and event_id = coalesce($1, event_id)`,
      [eventId],
    );
  const quiet = async () =>
    expect(
      await eventually(
        () => queued(),
        (left) => left.length === 0,
      ),
    ).toEqual([]);
  /** As a look leaves it that has decided to tell all who wait for it. */
  const decided = async (eventId: string) => {
    await ownerQuery('update ticket_waits set waits = false, told_at = $2 where event_id = $1', [
      eventId,
      t.clock.now(),
    ]);
    await ownerQuery(
      `insert into mail_queue (kind, org_id, event_id, user_id, due_at) select 'waiter.places_back', org_id, event_id, user_id, $2 from ticket_waits where event_id = $1`,
      [eventId, t.clock.now()],
    );
  };

  /** Every place is held by the organizer, each on its own. */
  const soldOut = async (
    capacity: number,
    event: Record<string, unknown> = {},
    { priceMinor = 0 } = {},
  ) => {
    const { event: made, venue } = await publishedEvent(
      organizer.api,
      standingClub(capacity),
      event,
      priceMinor,
    );
    return heldByUs(made.id, venue.sections[0]!.id, capacity);
  };
  const heldByUs = async (eventId: string, sectionId: string, capacity: number) => {
    const made = { id: eventId };
    const hold = async () => {
      const held = await organizer.api('POST', `/v1/events/${made.id}/holds`, {
        generalAdmission: [{ sectionId, quantity: 1 }],
      });
      expect(held.statusCode).toBe(201);
      return held.json<{ id: string }>().id;
    };
    const holds: string[] = [];
    for (let i = 0; i < capacity; i++) {
      holds.push(await hold());
    }
    // Nothing here is about a hold that runs out by itself
    await ownerQuery(
      `update holds set expires_at = expires_at + interval '30 days' where event_id = $1`,
      [made.id],
    );
    return {
      id: made.id,
      sectionId,
      release: async (count = 1) => {
        for (const id of holds.splice(0, count)) {
          expect((await organizer.api('DELETE', `/v1/holds/${id}`)).statusCode).toBeLessThan(300);
        }
      },
      holdAgain: async () => {
        holds.push(await hold());
        await ownerQuery(
          `update holds set expires_at = expires_at + interval '30 days' where id = $1`,
          [holds.at(-1)],
        );
      },
      /** One of them is not kept any more, and has not been let go either. */
      runOut: () =>
        ownerQuery('update holds set expires_at = $2 where id = $1', [
          holds.shift(),
          t.clock.now(),
        ]),
      holdFor: async ({ client }: Waiter) => {
        const held = await client.request(
          'POST',
          `/v1/store/${organizer.slug}/events/${made.id}/holds`,
          { body: { generalAdmission: [{ sectionId, quantity: 1 }] } },
        );
        expect(held.statusCode).toBe(201);
        return held.json<{ id: string }>().id;
      },
      buyFor: async ({ client }: Waiter, holdId: string) =>
        expect(
          (await client.request('POST', `/v1/store/${organizer.slug}/holds/${holdId}/claim`))
            .statusCode,
        ).toBeLessThan(300),
      wait: async (count: number): Promise<Waiter[]> => {
        const people: Waiter[] = [];
        for (let i = 0; i < count; i++) {
          const email = uniqueEmail('waiter');
          const client = await signInWithCode(t, email);
          people.push({ email, client });
          await ask(people.at(-1)!, made.id);
        }
        return people;
      },
    };
  };
  const ask = async ({ client }: Waiter, eventId: string) =>
    expect((await client.request('PUT', `/v1/account/waits/${eventId}`)).statusCode).toBe(204);
  const stop = async ({ client }: Waiter, eventId: string) =>
    expect((await client.request('DELETE', `/v1/account/waits/${eventId}`)).statusCode).toBe(204);
  /** How often each of them has heard. */
  const heard = (people: Waiter[]) =>
    people.map(({ email }) => mail.to(email).filter((subject) => subject === SUBJECT).length);
  const waitsOf = async ({ client }: Waiter) =>
    (await client.request('GET', '/v1/account/wishes')).json<{ waits: string[] }>().waits;

  it('are told to as many people as there are places, in the order they asked, and the next ones hear when nobody took them', async () => {
    const show = await soldOut(3);
    const people = await show.wait(4);
    await watch();
    expect(heard(people)).toEqual([0, 0, 0, 0]);

    await show.release(2);
    await watch();
    expect(heard(people)).toEqual([1, 1, 0, 0]);
    // The first two have a head start, and more looks change nothing about that
    await watch();
    expect(heard(people)).toEqual([1, 1, 0, 0]);
    await show.holdAgain();
    t.clock.advance(10 * MINUTE);
    await watch();
    expect(heard(people)).toEqual([1, 1, 1, 0]);

    const letter = mail.sent.find(
      ({ to, subject }) => to === people[0]!.email && subject === SUBJECT,
    )!;
    expect(letter.text).toContain(`/${organizer.slug}/events/${show.id}`);
    const [, code] = letter.text.match(/\/tickets\/stop#(\S+)/)!;
    expect(
      (await t.http.inject({ method: 'POST', url: '/v1/account/waits/stop', payload: { code } }))
        .statusCode,
    ).toBe(204);
    expect(await waitsOf(people[0]!)).toEqual([]);
    expect(await waitsOf(people[1]!)).toEqual([show.id]);
  });

  it('cause no mail when somebody else holds them again', async () => {
    const show = await soldOut(1);
    const people = await show.wait(2);
    for (let i = 0; i < 3; i++) {
      await show.release();
      await look();
      t.clock.advance(20);
      await show.holdAgain();
      await look();
      t.clock.advance(20);
    }
    await quiet();
    expect(heard(people)).toEqual([0, 0]);
  });

  it('are told to one person once a day at most, and again only after they were gone', async () => {
    const show = await soldOut(1);
    const people = await show.wait(1);
    await show.release();
    await watch();
    expect(heard(people)).toEqual([1]);
    // Still free the next day: that is no news
    t.clock.advance(DAY);
    await watch();
    expect(heard(people)).toEqual([1]);

    await show.holdAgain();
    await watch();
    await show.release();
    await watch();
    expect(heard(people)).toEqual([2]);
    // Gone and back within the day
    t.clock.advance(HALF_AN_HOUR);
    await show.holdAgain();
    await watch();
    await show.release();
    await watch();
    expect(heard(people)).toEqual([2]);
  });

  it('are told first to whoever never heard, and then to whoever heard longest ago', async () => {
    const show = await soldOut(1);
    const [first, second] = (await show.wait(2)) as [Waiter, Waiter];
    const again = async () => {
      await show.release();
      await watch();
      await show.holdAgain();
      t.clock.advance(11 * MINUTE);
      await watch();
    };
    await again();
    expect(heard([first, second])).toEqual([1, 0]);
    t.clock.advance(HALF_AN_HOUR);
    await again();
    expect(heard([first, second])).toEqual([1, 1]);
    t.clock.advance(DAY);
    // Whoever asked last has never heard, and all three may hear today
    const [third] = (await show.wait(1)) as [Waiter];
    await again();
    expect(heard([first, second, third])).toEqual([1, 1, 1]);
    await again();
    expect(heard([first, second, third])).toEqual([2, 1, 1]);
    await again();
    expect(heard([first, second, third])).toEqual([2, 2, 1]);
  });

  it('are told in the order people asked, also when somebody asks again', async () => {
    const show = await soldOut(1);
    const [first, second] = (await show.wait(2)) as [Waiter, Waiter];
    await ask(first, show.id);
    await stop(first, show.id);
    await ask(first, show.id);
    await show.release();
    await watch();
    expect(heard([first, second])).toEqual([1, 0]);
  });

  it('are told once that day to somebody who has stopped it and asked again, and to nobody who has stopped it', async () => {
    const show = await soldOut(1);
    const [again, stays] = (await show.wait(2)) as [Waiter, Waiter];
    await show.release();
    await watch();
    expect(heard([again, stays])).toEqual([1, 0]);
    await stop(again, show.id);
    expect(await waitsOf(again)).toEqual([]);
    await show.holdAgain();
    await ask(again, show.id);
    expect(await waitsOf(again)).toEqual([show.id]);
    await stop(stays, show.id);
    t.clock.advance(11 * MINUTE);
    await watch();
    await show.release();
    await watch();
    t.clock.advance(11 * MINUTE);
    await watch();
    expect(heard([again, stays])).toEqual([1, 0]);
  });

  it('are told to nobody who holds or has tickets, and whoever has some does not wait any more', async () => {
    const show = await soldOut(3);
    const people = await show.wait(3);
    await show.release(3);
    const [buys, holds] = people as [Waiter, Waiter, Waiter];
    await show.buyFor(buys, await show.holdFor(buys));
    await show.holdFor(holds);
    await watch();
    expect(heard(people)).toEqual([0, 0, 1]);
    expect(await waitsOf(buys)).toEqual([]);
    expect(await waitsOf(holds)).toEqual([show.id]);
  });

  it('are not told to whoever took one while the mail was on its way', async () => {
    const show = await soldOut(3);
    const people = (await show.wait(2)) as [Waiter, Waiter];
    const [holds, buys] = people;
    await show.release(3);
    await show.holdFor(holds);
    await show.buyFor(buys, await show.holdFor(buys));
    await decided(show.id);
    await quiet();
    expect(heard(people)).toEqual([0, 0]);
    // One place is still free, and who only held one still has their turn
    await ownerQuery(
      `update holds set expires_at = $2 where event_id = $1 and status = 'active' and buyer_id is not null`,
      [show.id, t.clock.now()],
    );
    await watch();
    expect(heard(people)).toEqual([1, 0]);
  });

  it('are places of the date that people wait for, which may sell only a part of its venue, and not those of a pass', async () => {
    const venue = (
      await organizer.api('POST', '/v1/venues', standingClub(10))
    ).json<VenueResponse>();
    const sectionId = venue.sections[0]!.id;
    const make = async (more: Record<string, unknown>) => {
      const made = await organizer.api('POST', '/v1/events', {
        venueId: venue.id,
        name: 'Opening Night',
        ticketTypes: [{ name: 'Floor', priceMinor: 0, currency: 'INR', sectionIds: [sectionId] }],
        sectionLimits: [{ sectionId, places: 1 }],
        startsAt: '2030-01-15T14:30:00.000Z',
        ...more,
      });
      expect(made.statusCode).toBe(201);
      const { id } = made.json<{ id: string }>();
      expect((await organizer.api('POST', `/v1/events/${id}/publish`)).statusCode).toBe(200);
      return heldByUs(id, sectionId, 1);
    };
    const date = await make({ moreDates: [{ startsAt: '2030-01-22T14:30:00.000Z' }] });
    const pass = await make({ passFor: date.id });
    const [forDate, forPass] = [await date.wait(1), await pass.wait(1)];
    await watch();
    expect([heard(forDate), heard(forPass)]).toEqual([[0], [0]]);
    await date.release();
    await watch();
    expect([heard(forDate), heard(forPass)]).toEqual([[1], [0]]);
  });

  it('come back when a hold runs out by itself, and when somebody gives their ticket back', async () => {
    const [ranOut, refunded] = [await soldOut(1), await soldOut(1)];
    const [one, two] = [await ranOut.wait(1), await refunded.wait(1)];
    const buyer = { email: uniqueEmail('gives-back'), client: await signInWithCode(t) };
    await refunded.release();
    await refunded.buyFor(buyer, await refunded.holdFor(buyer));
    await watch();
    expect([heard(one), heard(two)]).toEqual([[0], [0]]);
    await ranOut.runOut();
    const [sale] = await ownerQuery<{ id: string }>('select id from bookings where event_id = $1', [
      refunded.id,
    ]);
    // What a refund does with the places
    expect(
      await t.app
        .get(TenantDb)
        .withTenant(organizer.orgId, (tx) =>
          t.app.get(BookingsService).cancelBooking(tx, sale!.id),
        ),
    ).toBe(true);
    await watch();
    expect([heard(one), heard(two)]).toEqual([[1], [1]]);
  });

  it('are no news while sales are closed, and are once they open again', async () => {
    const show = await soldOut(1);
    const people = await show.wait(1);
    await organizer.api('POST', `/v1/events/${show.id}/close`);
    await show.release();
    await look();
    t.clock.advance(31);
    await look();
    // Not even written down: the sender would find them closed too
    expect(await queued(show.id)).toEqual([]);
    expect(await waitsOf(people[0]!)).toEqual([show.id]);
    expect((await organizer.api('POST', `/v1/events/${show.id}/reopen`)).statusCode).toBeLessThan(
      300,
    );
    await watch();
    expect(heard(people)).toEqual([1]);
  });

  it('are nothing that anybody waits for once the event is over, whether they had stopped or not', async () => {
    const show = await soldOut(1, {
      startsAt: new Date(t.clock.now().getTime() + 5 * 60 * MINUTE * 1000).toISOString(),
    });
    const [stops] = (await show.wait(1)) as [Waiter];
    const rows = () =>
      ownerQuery('select user_id from ticket_waits where event_id = $1', [show.id]);
    await stop(stops, show.id);
    await look();
    expect(await rows()).toHaveLength(1);
    t.clock.advance(6 * 60 * MINUTE);
    await look();
    expect(await rows()).toEqual([]);
  });

  it('are nothing that anybody waits for once the event is cancelled', async () => {
    const show = await soldOut(1);
    const people = await show.wait(1);
    expect((await organizer.owner.request('POST', `/v1/events/${show.id}/cancel`)).statusCode).toBe(
      202,
    );
    await show.release();
    await watch();
    expect(heard(people)).toEqual([0]);
    expect(await waitsOf(people[0]!)).toEqual([]);
  });

  it('are not looked for any more by a worker that stops', async () => {
    const show = await soldOut(1);
    const people = await show.wait(1);
    await show.release();
    await look();
    t.clock.advance(31);
    await Promise.all(
      workers.map((worker) => worker.get(PlacesBack).checkWaitedEvents(AbortSignal.abort())),
    );
    expect(await queued(show.id)).toEqual([]);
    await watch(0);
    expect(heard(people)).toEqual([1]);
  });

  it('go to the queue of a waiting room first', async () => {
    const show = await soldOut(1);
    const people = await show.wait(1);
    await ownerQuery('update events set waiting_room = true where id = $1', [show.id]);
    await show.release();
    await watch();
    t.clock.advance(5 * MINUTE);
    await watch();
    expect(heard(people)).toEqual([0]);
    t.clock.advance(7 * MINUTE);
    await watch();
    expect(heard(people)).toEqual([1]);
  });

  it('that are gone before the mail is sent are not told, and the person keeps their turn', async () => {
    const show = await soldOut(1);
    const people = await show.wait(1);
    await decided(show.id);
    await quiet();
    expect(heard(people)).toEqual([0]);
    await show.release();
    await watch();
    expect(heard(people)).toEqual([1]);
  });

  it('that are gone before the second try of a mail wait for the next day, since the first one may have arrived', async () => {
    const show = await soldOut(1);
    const people = await show.wait(1);
    await show.release();
    mail.failures.set(people[0]!.email, [new Error('The mail server hung up')]);
    await look();
    t.clock.advance(31);
    await look();
    await eventually(() => mail.failures.get(people[0]!.email)!.length === 0);
    await show.holdAgain();
    t.clock.advance(NEXT_TRY);
    await quiet();
    t.clock.advance(11 * MINUTE);
    await watch();
    await show.release();
    await watch();
    expect(heard(people)).toEqual([0]);
    t.clock.advance(DAY);
    await watch();
    expect(heard(people)).toEqual([1]);
  });
});
