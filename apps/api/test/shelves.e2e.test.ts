import { randomUUID } from 'node:crypto';
import { mapValues } from 'es-toolkit';
import type { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type ExploreAnswer,
  indiaDay,
  type Json,
  type Shelves,
  startOfIndiaDay,
  weekendOf,
} from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { publishedEvent, standingClub } from '@test/fixtures.js';
import {
  approve,
  Client,
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  type TestApp,
} from '@test/support.js';

const HOUR_MS = 3_600_000;
/** Other test files share the database, so this file's shows are all in cities of its own. */
const JAIPUR = 'Jaipur-shelves';
const KOCHI = 'Kochi-shelves';
const INDORE = 'Indore-shelves';

describe('the shelves of Explore (e2e)', () => {
  let t: TestApp;
  let anyone: Client;
  const organizers: Organizer[] = [];
  let made = 0;

  /** Each by the next organizer, so that nobody fills a shelf by accident. */
  const show = async (
    city: string,
    name: string,
    startsAt: Date,
    {
      by = organizers[made++ % organizers.length]!,
      wentOnSale = '20 days',
      priceMinor = 0,
      typed = {},
      ...more
    }: {
      by?: Organizer;
      wentOnSale?: string;
      priceMinor?: number;
      typed?: Record<string, unknown>;
      endsAt?: string;
      salesEndAt?: string;
    } = {},
  ) => {
    const shown = await publishedEvent(
      by.api,
      { ...standingClub(20), name: `${name} Hall`, city },
      { name, startsAt: startsAt.toISOString(), ...typed, ...more },
      priceMinor,
    );
    await ownerQuery(
      'update events set published_at = $2::timestamptz - $3::interval where id = $1',
      [shown.event.id, t.clock.now().toISOString(), wentOnSale],
    );
    return shown;
  };
  /** With a poster, an address and a description that says something. */
  const complete = async ({ event, venue }: Awaited<ReturnType<typeof show>>) => {
    const poster = randomUUID();
    await ownerQuery(
      "insert into media_files (id, org_id, status, width, height, created_at) select $1, org_id, 'ready', 800, 1000, now() from events where id = $2",
      [poster, event.id],
    );
    await ownerQuery(
      'update events set poster_id = $1, poster_width = 800, poster_height = 1000, description = $3 where id = $2',
      [poster, event.id, 'What happens, and who it is for. '.repeat(4)],
    );
    await ownerQuery("update venues set address = '4, Lamp Street' where id = $1", [venue.id]);
  };
  const shelves = async (city?: string) => {
    t.clock.advance(16); // an answer is kept for a moment
    const answer = await anyone.request(
      'GET',
      `/v1/discover/shelves?${new URLSearchParams(city ? { city } : {})}`,
    );
    expect(answer.statusCode).toBe(200);
    return answer.json<Json<Shelves>>();
  };
  const names = (events: { name: string }[]) => events.map(({ name }) => name);
  /** So many hours into a day in India. */
  const at = (day: string, hour: number) =>
    new Date(startOfIndiaDay(day).getTime() + hour * HOUR_MS);

  beforeAll(async () => {
    t = await createTestApp();
    anyone = new Client(t.http);
    // To the next Wednesday, so that the whole weekend is to come
    const today = new Date(`${indiaDay(t.clock.now())}T00:00:00Z`).getUTCDay();
    t.clock.advance(((3 - today + 7) % 7) * 86_400);
    for (const name of ['one', 'two', 'three', 'four', 'five', 'six']) {
      organizers.push(await createOrganizer(t, `shelf-${name}`));
    }
    await approve(...organizers);
  });
  afterAll(() => t.app.close());

  it('has the weekend by days, then what is new and does not stand there', async () => {
    const [saturday, sunday] = weekendOf(indiaDay(t.clock.now())) as [string, string];
    for (let i = 0; i < 5; i++) {
      await show(JAIPUR, `Sat ${i}`, at(saturday, 10 + i), {
        wentOnSale: i === 0 ? '1 day' : '20 days',
      });
    }
    await show(JAIPUR, 'Sun 0', at(sunday, 0.5));
    await show(JAIPUR, 'Since Friday', at(saturday, -3), {
      endsAt: at(sunday, 20).toISOString(),
      salesEndAt: at(sunday, 18).toISOString(),
    });
    for (let i = 0; i < 4; i++) {
      await show(JAIPUR, `New ${i}`, at(sunday, 100 + i), {
        wentOnSale: '6 days',
        priceMinor: 90_000,
      });
    }
    await show(JAIPUR, 'Not New', at(sunday, 90), { wentOnSale: '8 days' });

    // Four that fit each of the shelves for which a place needs more events
    for (let i = 0; i < 4; i++) {
      await show(JAIPUR, `Next ${i}`, at(saturday, 7 * 24 + 10 + i), {
        priceMinor: 90_000,
        typed: { type: 'fairs-and-markets', setting: 'outdoors', languages: ['mr'] },
      });
    }

    const { weekend, fresh, elsewhere, nextWeekend, festivals, outdoors, inLanguage } =
      await shelves(JAIPUR);
    expect([nextWeekend, festivals, outdoors, inLanguage]).toEqual([[], [], [], null]);
    expect(weekend?.days.map(({ day, events }) => [day, names(events)])).toEqual([
      [saturday, ['Sat 0', 'Sat 1', 'Sat 2', 'Sat 3']],
      [sunday, ['Sun 0']],
    ]);
    // As many as "This weekend" finds, where what began on Friday is on too
    expect(weekend?.events).toBe(7);
    expect(names(fresh)).toEqual(['New 0', 'New 1', 'New 2', 'New 3']);
    expect(elsewhere).toEqual([]);
    expect(weekend?.days[0]?.events[0]).toMatchObject({
      poster: null,
      left: 'many',
      store: { slug: expect.any(String) },
    });
    expect(weekend?.days[0]?.events[0]).not.toHaveProperty('orgId');
  });

  it('leaves out what is sold out, so somebody else moves up', async () => {
    const [saturday] = weekendOf(indiaDay(t.clock.now())) as [string];
    const by = organizers[0]!;
    const { event, venue } = await show(JAIPUR, 'Too Early', at(saturday, 9), { by });
    expect(
      (
        await by.api('POST', `/v1/events/${event.id}/holds`, {
          generalAdmission: [{ sectionId: venue.sections[0]!.id, quantity: 10 }],
        })
      ).statusCode,
    ).toBe(201);
    expect(names((await shelves(JAIPUR)).weekend!.days[0]!.events)).toContain('Too Early');
    expect(
      (
        await by.api('POST', `/v1/events/${event.id}/holds`, {
          generalAdmission: [{ sectionId: venue.sections[0]!.id, quantity: 10 }],
        })
      ).statusCode,
    ).toBe(201);
    const valkey = t.app.get<Redis>(VALKEY);
    await valkey.del(await valkey.keys('discover:*'));
    expect(names((await shelves(JAIPUR)).weekend!.days[0]!.events)).toEqual([
      'Sat 0',
      'Sat 1',
      'Sat 2',
      'Sat 3',
    ]);
  });

  it('leaves room for others, however many events one organizer has, and puts what says enough first', async () => {
    const [saturday, sunday] = weekendOf(indiaDay(t.clock.now())) as [string, string];
    // More than are looked at for a shelf, all before the others
    for (let i = 0; i < 22; i++) {
      await complete(
        await show(KOCHI, `Alone ${i}`, at(saturday, i / 100), { by: organizers[0]! }),
      );
    }
    for (const [i, by] of organizers.slice(1, 4).entries()) {
      await show(KOCHI, `Other ${i}`, at(saturday, 10 + i), { by });
    }
    expect(names((await shelves(KOCHI)).weekend!.days[0]!.events)).toEqual([
      'Alone 0',
      'Alone 1',
      'Other 0',
      'Other 1',
    ]);
    await complete(await show(KOCHI, 'Says Enough', at(saturday, 20), { by: organizers[4]! }));
    expect(names((await shelves(KOCHI)).weekend!.days[0]!.events)).toEqual([
      'Alone 0',
      'Alone 1',
      'Other 0',
      'Says Enough',
    ]);
    expect((await shelves(KOCHI)).weekend!.days.some(({ day }) => day === sunday)).toBe(false);
  });

  describe('in a city with enough events for all of them', () => {
    const PUNE = 'Pune-shelves';
    const HOUR_OF_DAY = 12;
    /** With the booking fee, a buyer pays ₹499.99 for the first and ₹500.01 for the second. */
    const [DEAREST_CHEAP, CHEAPEST_DEAR] = [48_290, 48_291];
    /** Each event is of one kind only, so that a section shows whether its rule holds. */
    const four = async (
      name: string,
      day: number,
      typed: Record<string, unknown>,
      { priceMinor = CHEAPEST_DEAR, ...more }: { priceMinor?: number; wentOnSale?: string } = {},
    ) => {
      for (let i = 0; i < 4; i++) {
        await complete(
          await show(PUNE, `${name} ${i}`, at(dayAfter(day), HOUR_OF_DAY + i), {
            priceMinor,
            typed,
            ...more,
          }),
        );
      }
    };
    const dayAfter = (days: number) =>
      indiaDay(startOfIndiaDay(weekendOf(indiaDay(t.clock.now()))[0]!, days));

    beforeAll(async () => {
      await four('Sat', 0, { type: 'plays' });
      await four('Cheap', 20, { type: 'plays' }, { priceMinor: DEAREST_CHEAP });
      await four('Child', 21, { type: 'childrens-theatre' });
      await four('Next', 7, { type: 'plays' });
      await four('New', 22, { type: 'plays' }, { wentOnSale: '2 days' });
      await four('Fair', 23, { type: 'fairs-and-markets' });
      await four('Trek', 24, { type: 'treks', level: 'easy', weather: 'goes_ahead' });
      await four('Marathi', 25, { type: 'plays', languages: ['mr', 'en'] });
      await four('Hindi', 26, { type: 'plays', languages: ['hi'] });
      await four('Picked', 27, { type: 'plays' });
      await ownerQuery(
        "update events set picked_at = now() where name like 'Picked %' and venue_id in (select id from venues where city = $1)",
        [PUNE],
      );
      for (let i = 0; i < 10; i++) {
        // Cheap enough, and without all that a shelf of a large city asks for
        await show(PUNE, `Plain ${i}`, at(dayAfter(19), i), {
          typed: { languages: i === 0 ? ['gu'] : [] },
        });
      }
      const dollars = await show(PUNE, 'Dollars', at(dayAfter(18), HOUR_OF_DAY), {
        priceMinor: 4_000,
        typed: { type: 'plays' },
      });
      await ownerQuery("update ticket_types set currency = 'USD' where event_id = $1", [
        dollars.event.id,
      ]);
      await complete(dollars);
      await complete(
        await show(PUNE, 'For Adults', at(dayAfter(18), HOUR_OF_DAY), {
          priceMinor: CHEAPEST_DEAR,
          typed: { type: 'plays', forChildren: true, minAge: 21 },
        }),
      );
    }, 120_000);

    it('has a section for each of them, and no event in two', async () => {
      const { weekend, elsewhere, now: _, inLanguage, ...rows } = await shelves(PUNE);
      const each = (name: string) => [0, 1, 2, 3].map((i) => `${name} ${i}`);
      expect(weekend?.days.map(({ events }) => names(events))).toEqual([each('Sat')]);
      expect(mapValues(rows, names)).toEqual({
        picked: each('Picked'),
        affordable: each('Cheap'),
        forChildren: each('Child'),
        nextWeekend: each('Next'),
        fresh: each('New'),
        festivals: each('Fair'),
        outdoors: each('Trek'),
      });
      expect(inLanguage?.language).toBe('mr');
      expect(names(inLanguage!.events)).toEqual(each('Marathi'));
      expect(elsewhere).toEqual([]);
    });

    it.each([
      ['Sat 0', 'weekend'],
      ['Picked 0', 'picked'],
      ['Cheap 0', 'affordable'],
      ['Child 0', 'for_children'],
      ['Next 0', 'next_weekend'],
      ['New 0', 'fresh'],
      ['Fair 0', 'festivals'],
      ['Trek 0', 'outdoors'],
      ['Marathi 0', 'in_language'],
    ])('tells the organizer of "%s" that it stands on %s', async (name, shelf) => {
      const [event] = await ownerQuery<{ id: string; org_id: string }>(
        'select event.id, event.org_id from events event join venues on venues.id = venue_id where event.name = $1 and city = $2',
        [name, PUNE],
      );
      const { api } = organizers.find(({ orgId }) => orgId === event!.org_id)!;
      const answer = await api('GET', `/v1/events/${event!.id}/explore`);
      expect(answer.json<Json<ExploreAnswer>>().place?.top).toEqual({ shelf, miss: null });
    });

    it('shows one that fits several in the first of them only', async () => {
      await complete(
        await show(PUNE, 'Fits All', at(dayAfter(0), HOUR_OF_DAY - 1), {
          priceMinor: 10_000,
          typed: { type: 'childrens-theatre', languages: ['mr'] },
          wentOnSale: '1 day',
        }),
      );
      const answer = await shelves(PUNE);
      expect(names(answer.forChildren)).toEqual([
        'Fits All',
        'Child 0',
        'Child 1',
        'Child 2',
        'Child 3',
      ]);
      expect(JSON.stringify(answer).split('"Fits All"')).toHaveLength(2);
    });
  });

  it('has only what is left of the weekend on a Sunday', async () => {
    const [, sunday] = weekendOf(indiaDay(t.clock.now())) as [string, string];
    await show(INDORE, 'Began', at(sunday, 10), {
      endsAt: at(sunday, 22).toISOString(),
      salesEndAt: at(sunday, 21).toISOString(),
    });
    for (let i = 0; i < 4; i++) {
      await show(INDORE, `Tonight ${i}`, at(sunday, 18 + i));
    }
    for (let i = 0; i < 4; i++) {
      await show(INDORE, `Later ${i}`, at(sunday, 60 + i));
    }
    t.clock.advance((at(sunday, 12).getTime() - t.clock.now().getTime()) / 1000);
    expect(
      (await shelves(INDORE)).weekend?.days.map(({ day, events }) => [day, names(events)]),
    ).toEqual([[sunday, ['Tonight 0', 'Tonight 1', 'Tonight 2', 'Tonight 3']]]);
  });

  it('refuses a city that is longer than any', async () => {
    expect(
      (await anyone.request('GET', `/v1/discover/shelves?city=${'a'.repeat(200)}`)).statusCode,
    ).toBe(400);
  });
});
