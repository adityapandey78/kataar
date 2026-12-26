import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { indiaDay, type Json, type Shelves, startOfIndiaDay, weekendOf } from '@kataar/shared';
import { publishedEvent, standingClub } from '@test/fixtures.js';
import {
  approve,
  Client,
  createOrganizer,
  createTestApp,
  type Organizer,
  type TestApp,
} from '@test/support.js';

const HOUR_MS = 3_600_000;

describe('the shelves for all of India (e2e)', () => {
  let t: TestApp;
  const organizers: Organizer[] = [];

  beforeAll(async () => {
    t = await createTestApp();
    // To the next Wednesday, so that the whole weekend is to come
    const today = new Date(`${indiaDay(t.clock.now())}T00:00:00Z`).getUTCDay();
    t.clock.advance(((3 - today + 7) % 7) * 86_400);
    for (const name of ['one', 'two', 'three', 'four', 'five', 'six']) {
      organizers.push(await createOrganizer(t, `india-${name}`));
    }
    await approve(...organizers);
  });
  afterAll(() => t.app.close());

  const children = async (from: number, hours: number, cities: string[]) => {
    const saturday = startOfIndiaDay(weekendOf(indiaDay(t.clock.now()))[0]!).getTime();
    for (const [i, city] of cities.entries()) {
      const nth = from + i;
      await publishedEvent(
        organizers[nth % organizers.length]!.api,
        { ...standingClub(20), name: `Hall ${nth}`, city },
        {
          name: `Child ${nth}`,
          type: 'childrens-theatre',
          startsAt: new Date(saturday + (hours + i) * HOUR_MS).toISOString(),
        },
      );
    }
  };
  const shelves = async (query = '') => {
    t.clock.advance(16); // an answer is kept for a moment
    const answer = await new Client(t.http).request('GET', `/v1/discover/shelves${query}`);
    expect(answer.statusCode).toBe(200);
    return answer.json<Json<Shelves>>();
  };
  const names = (events: { name: string }[]) => events.map(({ name }) => name);

  it('are none for a city with a few events, which offers other cities instead', async () => {
    await children(0, 100, ['Surat', 'Surat', 'Pune', 'Pune', 'Pune', 'Kochi', 'Indore', 'Bhopal']);
    const { weekend, forChildren, affordable, fresh, elsewhere } = await shelves('?city=Surat');
    expect([weekend, forChildren, affordable, fresh]).toEqual([null, [], [], []]);
    expect(names(elsewhere)).toEqual(['Child 2', 'Child 3', 'Child 5', 'Child 6', 'Child 7']);
  });

  it('have two events of a city at most, however many it has, and count one city by all of its names', async () => {
    await children(8, 60, ['Bengaluru', 'Bangalore', 'Bengaluru', 'Bangalore']);
    const { forChildren, elsewhere, inLanguage } = await shelves();
    expect(names(forChildren)).toEqual(['Child 8', 'Child 9', 'Child 0', 'Child 1', 'Child 2']);
    expect([elsewhere, inLanguage]).toEqual([[], null]);
  });
});
