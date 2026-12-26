import type { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuditLog, Discovery, ExploreAnswer, Json, Shelves } from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { DB } from '@/common/db/db.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ModerationService } from '@/modules/catalog/services/moderation.service.js';
import { FiguresService } from '@/modules/discover/services/figures.service.js';
import { GreetingsService } from '@/modules/greetings/services/greetings.service.js';
import { ChecksService } from '@/modules/trust/services/checks.service.js';
import { EventReportsService } from '@/modules/trust/services/event-reports.service.js';
import { readCommand } from '@/operator/domain/command.js';
import { refusalOf } from '@/operator/helpers/refusal.js';
import { OperatorService } from '@/operator/services/operator.service.js';
import {
  type PublishedEvent,
  publishedEvent,
  standingClub,
  type VenueResponse,
} from '@test/fixtures.js';
import {
  approve,
  Client,
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  testEnv,
  type TestApp,
} from '@test/support.js';

const DAY_MS = 86_400_000;
/** Other test files share the database, so every test here has a city of its own. */
describe('picked by Kataar (e2e)', () => {
  let t: TestApp;
  let anyone: Client;
  let kataar: ModerationService;
  let operator: OperatorService;
  const organizers: Organizer[] = [];

  const inDays = (days: number) => new Date(t.clock.now().getTime() + days * DAY_MS).toISOString();
  const show = (city: string, name: string, by: number, more: Record<string, unknown> = {}) =>
    publishedEvent(
      organizers[by]!.api,
      { ...standingClub(2), name: `${name} Hall`, city },
      { name, startsAt: inDays(20 + by), ...more },
      0,
    );
  /** Enough for shelves, also after one is gone, and four of them picked. */
  const cityWithPicks = async (city: string): Promise<PublishedEvent[]> => {
    const all = await Promise.all(
      Array.from({ length: 9 }, (_, by) => show(city, `Show ${by}`, by)),
    );
    for (const { event } of all.slice(0, 4)) {
      await kataar.pick(event.id);
    }
    return all;
  };
  const ask = async <T>(path: string, query: Record<string, string>) => {
    t.clock.advance(31); // answers and places are kept for a moment
    const answer = await anyone.request('GET', `/v1/${path}?${new URLSearchParams(query)}`);
    expect(answer.statusCode).toBe(200);
    return answer.json<Json<T>>();
  };
  const shelf = async (city: string) =>
    (await ask<Shelves>('discover/shelves', { city })).picked.map(({ name }) => name);
  const list = async (city: string) => {
    const { events, counts } = await ask<Discovery>('discover', { city, picked: 'true' });
    expect(counts?.total).toBe(events.length);
    return events.map(({ name }) => name);
  };
  /** Valkey keeps how many places are left for half a minute by a clock of its own. */
  const forgetPlaces = (eventId: string) =>
    t.app.get<Redis>(VALKEY).del(`discover:left:${eventId}`);
  /** Every place it has. */
  const holdAll = async (
    { event, venue }: { event: { id: string }; venue: VenueResponse },
    by: number,
  ) => {
    const hold = await organizers[by]!.api('POST', `/v1/events/${event.id}/holds`, {
      seatIds: [],
      generalAdmission: [{ sectionId: venue.sections[0]!.id, quantity: 2 }],
    });
    expect(hold.statusCode).toBe(201);
    await forgetPlaces(event.id);
    return hold.json<{ id: string }>().id;
  };
  /** One event on several dates, all on sale. */
  const series = async (city: string, name: string, by: number, days: number[]) => {
    const { api } = organizers[by]!;
    const venue = (
      await api('POST', '/v1/venues', { ...standingClub(2), name: `${name} Hall`, city })
    ).json<VenueResponse>();
    const [startsAt, ...more] = days.map(inDays);
    const ticketTypes = [
      { name: 'Entry', priceMinor: 0, currency: 'INR', sectionIds: [venue.sections[0]!.id] },
    ];
    const body = { venueId: venue.id, name, startsAt, ticketTypes };
    const { id } = (
      await api('POST', '/v1/events', {
        ...body,
        moreDates: more.map((one) => ({ startsAt: one })),
      })
    ).json<{ id: string }>();
    expect((await api('POST', `/v1/events/${id}/publish?dates=coming`)).statusCode).toBe(200);
    const dates = await ownerQuery<{ id: string }>(
      'select id from events where series_id = $1 order by starts_at',
      [id],
    );
    return { id, api, venue, body, dates };
  };
  const callOff = (id: string) =>
    ownerQuery("update events set status = 'closed', cancelled_at = now() where id = $1", [id]);
  const command = async (...words: string[]) => operator.run(readCommand(words)!);

  beforeAll(async () => {
    t = await createTestApp();
    anyone = new Client(t.http);
    const the = <T>(service: new (...args: never[]) => T) =>
      t.app.get<T>(service, { strict: false });
    kataar = the(ModerationService);
    operator = new OperatorService(
      t.app.get(DB),
      testEnv(),
      the(TenantDb),
      the(ChecksService),
      the(EventReportsService),
      kataar,
      the(GreetingsService),
      the(FiguresService),
      t.clock,
    );
    for (let i = 0; i < 9; i++) {
      organizers.push(await createOrganizer(t, `picked-${i}`));
    }
    await approve(...organizers);
  });
  afterAll(() => t.app.close());

  it('stands on a shelf of its own from four on, not among the others as well, and is written down once', async () => {
    const city = 'Satara-picks';
    const all = await Promise.all(
      Array.from({ length: 8 }, (_, by) => show(city, `Show ${by}`, by)),
    );
    for (const { event } of all.slice(0, 3)) {
      await kataar.pick(event.id);
    }
    expect(await shelf(city)).toEqual([]);
    expect(await list(city)).toEqual(['Show 0', 'Show 1', 'Show 2']);

    await kataar.pick(all[3]!.event.id);
    await kataar.pick(all[3]!.event.id);
    expect(await shelf(city)).toEqual(['Show 0', 'Show 1', 'Show 2', 'Show 3']);
    expect(
      (await ask<Shelves>('discover/shelves', { city })).affordable.map(({ name }) => name),
    ).toEqual(['Show 4', 'Show 5', 'Show 6', 'Show 7']);
    const { data } = (await organizers[3]!.owner.request('GET', '/v1/audit-events')).json<
      Json<AuditLog>
    >();
    expect(data.filter(({ action }) => action === 'event.picked')).toMatchObject([
      { actor: { type: 'system' }, target: { id: all[3]!.event.id } },
    ]);

    await kataar.unpick(all[3]!.event.id);
    expect(await list(city)).toEqual(['Show 0', 'Show 1', 'Show 2']);
  });

  it('leaves by itself when it sells out, and comes back with the first place that is free', async () => {
    const city = 'Karad-picks';
    const all = await cityWithPicks(city);
    await kataar.pick(all[4]!.event.id);
    const hold = await holdAll(all[1]!, 1);
    expect(await shelf(city)).toEqual(['Show 0', 'Show 2', 'Show 3', 'Show 4']);
    expect(await list(city)).toEqual(['Show 0', 'Show 2', 'Show 3', 'Show 4']);
    expect((await organizers[1]!.api('DELETE', `/v1/holds/${hold}`)).statusCode).toBeLessThan(300);
    await forgetPlaces(all[1]!.event.id);
    expect(await shelf(city)).toEqual(['Show 0', 'Show 1', 'Show 2', 'Show 3', 'Show 4']);
  });

  it.each<[string, string, (event: { id: string }) => Promise<unknown>]>([
    [
      'is over',
      'Miraj-picks',
      ({ id }) =>
        ownerQuery(
          "update events set starts_at = now() - interval '400 days', sales_end_at = null where id = $1",
          [id],
        ),
    ],
    [
      'is off Explore',
      'Barsi-picks',
      ({ id }) => kataar.takeOffExplore(id, 'We cannot find this venue.'),
    ],
    ['is stopped', 'Latur-picks', ({ id }) => kataar.stopSales(id, 'The venue does not know it.')],
    ['is cancelled', 'Purna-picks', ({ id }) => callOff(id)],
  ])('leaves by itself when it %s', async (_what, city, end) => {
    const all = await cityWithPicks(city);
    await kataar.pick(all[4]!.event.id);
    expect(await shelf(city)).toHaveLength(5);
    await end(all[2]!.event);
    expect(await shelf(city)).toEqual(['Show 0', 'Show 1', 'Show 3', 'Show 4']);
    expect(await list(city)).toEqual(['Show 0', 'Show 1', 'Show 3', 'Show 4']);
    // While one of them is stopped, nothing else of its organizer goes on sale
    await kataar.liftStop(all[2]!.event.id);
  });

  it('shows five at most, nothing where a city has too few events, and also what has begun and still sells', async () => {
    const city = 'Sangli-picks';
    const all = await cityWithPicks(city);
    for (const { event } of all.slice(4, 6)) {
      await kataar.pick(event.id);
    }
    expect(await shelf(city)).toEqual(['Show 0', 'Show 1', 'Show 2', 'Show 3', 'Show 4']);
    await ownerQuery(
      "update events set starts_at = now() - interval '3 days', ends_at = now() + interval '900 days', sales_end_at = now() + interval '900 days' where id = $1",
      [all[5]!.event.id],
    );
    expect(await shelf(city)).toEqual(['Show 5', 'Show 0', 'Show 1', 'Show 2', 'Show 3']);

    const small = 'Vita-picks';
    const few = await Promise.all(
      Array.from({ length: 7 }, (_, by) => show(small, `Few ${by}`, by)),
    );
    for (const { event } of few.slice(0, 4)) {
      await kataar.pick(event.id);
    }
    expect(await shelf(small)).toEqual([]);
    expect(await list(small)).toHaveLength(4);
  });

  it('counts only what still has places, on whichever page of the list that would stand', async () => {
    const city = 'Wardha-picks';
    const all = await cityWithPicks(city);
    await holdAll(all[2]!, 2);
    const first = await ask<Discovery>('discover', { city, picked: 'true', limit: '2' });
    expect([first.counts?.total, first.events.map(({ name }) => name)]).toEqual([
      3,
      ['Show 0', 'Show 1'],
    ]);
    const second = await ask<Discovery>('discover', {
      city,
      picked: 'true',
      limit: '2',
      cursor: first.nextCursor!,
    });
    expect([second.events.map(({ name }) => name), second.nextCursor]).toEqual([['Show 3'], null]);

    // Nor is it promised under its day
    const { startsAt } = (await ask<Discovery>('discover', { city })).events.find(
      ({ name }) => name === 'Show 2',
    )!;
    const sameDay = await show(city, 'Same Day', 8, { startsAt });
    await kataar.pick(sameDay.event.id);
    const { days } = await ask<Discovery>('discover', { city, picked: 'true', perDay: '1' });
    expect(days!.map(({ shown, events }) => [shown, events])).toEqual([
      [1, 1],
      [1, 1],
      [1, 1],
      [1, 1],
    ]);
  });

  it('tells its organizer that it stands there, and nothing about the shelves it left for it', async () => {
    const city = 'Akola-picks';
    const all = await cityWithPicks(city);
    expect(await shelf(city)).toHaveLength(4);
    const answer = await organizers[0]!.api('GET', `/v1/events/${all[0]!.event.id}/explore`);
    expect(answer.json<Json<ExploreAnswer>>().place).toEqual({
      city,
      top: { shelf: 'picked', miss: null },
    });
  });

  it('is a whole series and one card, which shows the next date with places and leaves with the last of them', async () => {
    const city = 'Nanded-picks';
    const { id, venue, dates } = await series(city, 'Every Week', 8, [10, 17]);
    await kataar.pick(id);
    const card = async () =>
      (await ask<Discovery>('discover', { city, picked: 'true' })).events.map((event) => event.id);
    expect(await card()).toEqual([dates[0]!.id]);
    await holdAll({ event: dates[0]!, venue }, 8);
    expect(await card()).toEqual([dates[1]!.id]);
    await holdAll({ event: dates[1]!, venue }, 8);
    expect(await card()).toEqual([]);
  });

  it('passes over a date that is cancelled', async () => {
    const { id, dates } = await series('Jalna-picks', 'One Is Off', 7, [10, 17]);
    await callOff(dates[0]!.id);
    await kataar.pick(id);
    expect(
      await ownerQuery('select id from events where series_id = $1 and picked_at is not null', [
        id,
      ]),
    ).toEqual([{ id: dates[1]!.id }]);
  });

  it('is what somebody has seen: a date that is added later waits until it is picked too, whatever its organizer makes of it', async () => {
    const [city, other] = ['Parbhani-picks', 'Beed-picks'];
    const { id, api, body } = await series(city, 'Seen by Kataar', 7, [10, 17]);
    await kataar.pick(id);
    const added = (
      await api('POST', `/v1/events/${id}/dates`, { dates: [{ startsAt: inDays(24) }] })
    ).json<{ added: { id: string }[] }>().added[0]!.id;
    // Nobody has put it on sale yet, so there is nothing to see
    await kataar.pick(id);
    const elsewhere = (
      await api('POST', '/v1/venues', { ...standingClub(2), name: 'Another Hall', city: other })
    ).json<VenueResponse>();
    const ticketTypes = [
      {
        name: 'Entry',
        priceMinor: 900_000,
        currency: 'INR',
        sectionIds: [elsewhere.sections[0]!.id],
      },
    ];
    expect(
      (
        await api('PUT', `/v1/events/${added}`, {
          ...body,
          venueId: elsewhere.id,
          name: 'Something Else',
          startsAt: inDays(24),
          ticketTypes,
        })
      ).statusCode,
    ).toBe(200);
    expect((await api('POST', `/v1/events/${added}/publish`)).statusCode).toBe(200);
    expect(await list(other)).toEqual([]);
    expect(await list(city)).toEqual(['Seen by Kataar']);

    await kataar.pick(id);
    expect(await list(other)).toEqual(['Something Else']);
  });

  it('has no organizer twice in one city, however it is written, until the first is over', async () => {
    const [first, second, elsewhere] = [
      await show('Bombay', 'Pick A', 7),
      await show('Mumbai', 'Pick B', 7),
      await show('Osmanabad-picks', 'Pick C', 7),
    ];
    await kataar.pick(first.event.id);
    await expect(kataar.pick(second.event.id)).rejects.toMatchObject({
      code: 'event.organizer_is_picked',
    });
    await kataar.pick(elsewhere.event.id);
    await ownerQuery(
      "update events set starts_at = now() - interval '400 days', sales_end_at = null where id = $1",
      [first.event.id],
    );
    await kataar.pick(second.event.id);
  });

  describe('by command', () => {
    it('refuses a second one in a clean sentence, whatever its organizer has written', async () => {
      const [first, second] = [
        await show('Jalna-picks', 'Said\u001b[2K\nPicked.', 5),
        await show('Jalna-picks', 'Pick E', 5),
      ];
      expect(await command('pick', first.event.id)).toMatch(/^Picked\./);
      const refusal = await command('pick', second.event.id).then(() => null, refusalOf);
      expect(refusal).toMatch(
        /^"Said \[2K Picked\." \([0-9a-f-]{36}\) of the same organizer is picked in this city already/,
      );
      expect(refusal).not.toMatch(/\p{Cc}/u);
    });

    it('takes one off again, which is written down', async () => {
      const { event } = await show('Dhule-picks', 'For a While', 4);
      await command('pick', event.id);
      expect(await command('unpick', event.id)).toBe('No longer picked.');
      expect(await list('Dhule-picks')).toEqual([]);
      const written = await ownerQuery<{ action: string }>(
        "select action from audit_events where target_id = $1 and action like 'event.%picked' order by id",
        [event.id],
      );
      expect(written.map(({ action }) => action)).toEqual(['event.picked', 'event.unpicked']);
    });

    it('lists what is picked, each series once, and what was changed since', async () => {
      const { id, api } = await series('Yavatmal-picks', 'Looked at\u001b[2K', 3, [10, 17]);
      const { event: over } = await show('Yavatmal-picks', 'Long Over', 4);
      await kataar.pick(id);
      await kataar.pick(over.id);
      await ownerQuery(
        "update events set starts_at = now() - interval '400 days', sales_end_at = null where id = $1",
        [over.id],
      );
      const about = async () => (await command('list')).split('Picked by Kataar: ')[1]!;
      const before = await about();
      expect(before).toContain(`${id}  Looked at [2K, Yavatmal-picks, 2 dates`);
      expect(before.split('Looked at')).toHaveLength(2);
      expect(before).not.toContain('Long Over');
      const entry = (text: string) =>
        text.slice(text.indexOf(id)).split('\n').slice(0, 3).join('\n');
      expect(entry(before)).toContain('Not changed since');

      expect(
        (
          await api('PUT', `/v1/events/${id}/description`, {
            description: 'Something else altogether.',
          })
        ).statusCode,
      ).toBe(200);
      expect(entry(await about())).toMatch(/Changed since: event\.description_changed, \d{4}-/);
    });
  });

  it('is nothing that an organizer or a stranger can do or set', async () => {
    const { event } = await show('Hingoli-picks', 'Mine', 6);
    const { api } = organizers[6]!;
    for (const [method, path] of [
      ['PUT', 'pick'],
      ['POST', 'pick'],
      ['PUT', 'picked'],
    ] as const) {
      expect((await api(method, `/v1/events/${event.id}/${path}`, {})).statusCode).toBe(404);
      expect((await anyone.request(method, `/v1/events/${event.id}/${path}`, {})).statusCode).toBe(
        404,
      );
    }
    expect(
      (await api('PUT', `/v1/events/${event.id}/visit`, { pickedAt: inDays(0) })).statusCode,
    ).toBe(400);
    expect(await list('Hingoli-picks')).toEqual([]);
    await expect(kataar.pick('01a2ab99-28f9-7b2e-99a4-0edcb94973c4')).rejects.toThrow(
      'No published event has this id',
    );
  });
});
