import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { indiaDay } from '@kataar/shared';
import { FiguresService } from '@/modules/discover/services/figures.service.js';
import { SearchTally } from '@/modules/discover/services/search-tally.js';
import { publishedEvent, smallTheatre, standingClub } from '@test/fixtures.js';
import {
  approve,
  Client,
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  signInWithCode,
  type TestApp,
  uniqueEmail,
} from '@test/support.js';

const DAY_MS = 86_400_000;

/** They count every organizer and every search, so no other file may sell or search meanwhile. */
describe("Kataar's own figures (e2e)", () => {
  let t: TestApp;
  let organizer: Organizer;

  beforeAll(async () => {
    t = await createTestApp();
    organizer = await createOrganizer(t, 'figures');
    await approve(organizer);
  });
  afterAll(() => t.app.close());

  const inHours = (hours: number) =>
    new Date(t.clock.now().getTime() + hours * 3_600_000).toISOString();

  describe('of what Explore is worth', () => {
    const figures = () =>
      t.app
        .get(FiguresService, { strict: false })
        .loadSince(new Date(t.clock.now().getTime() - 28 * DAY_MS));
    const onSale = (change: object = {}) =>
      publishedEvent(
        organizer.api,
        { ...smallTheatre, address: 'MG Road' },
        { startsAt: inHours(100), endsAt: inHours(103), endIsGuess: true, ...change },
        0,
      );

    it('add up the tickets of all stores, and what organizers call an event of no type', async () => {
      const { event, venue } = await onSale({ suggestedType: 'Kite flying' });
      const floor = venue.sections[1]!.id;
      const before = await figures();
      const buyer = await signInWithCode(t, uniqueEmail('kite'));
      const hold = await buyer.request(
        'POST',
        `/v1/store/${organizer.slug}/events/${event.id}/holds`,
        { body: { generalAdmission: [{ sectionId: floor, quantity: 4 }], fromExplore: true } },
      );
      expect(
        (
          await buyer.request(
            'POST',
            `/v1/store/${organizer.slug}/holds/${hold.json<{ id: string }>().id}/claim`,
          )
        ).statusCode,
      ).toBe(201);
      const desk = (
        await organizer.api('POST', `/v1/events/${event.id}/holds`, {
          generalAdmission: [{ sectionId: floor, quantity: 5 }],
        })
      ).json<{ id: string }>();
      expect((await organizer.api('POST', `/v1/holds/${desk.id}/confirm`)).statusCode).toBe(200);

      const after = await figures();
      expect([after.sold - before.sold, after.fromExplore - before.fromExplore]).toEqual([4, 4]);
      expect(after.words).toContainEqual({ word: 'Kite flying', events: 1 });
    });

    it('count a listing as whole only when nothing is missing, and nothing was only guessed', async () => {
      const { event } = await onSale({ type: 'garba' });
      const { listed, whole } = (await figures()).listings;
      const isWholeWith = async (change: string, ...values: unknown[]) => {
        await ownerQuery(`update events set ${change} where id = $1`, [event.id, ...values]);
        const { listings } = await figures();
        expect(listings.listed).toBe(listed);
        return listings.whole - whole === 1;
      };
      const poster = randomUUID();
      await ownerQuery(
        "insert into media_files (id, org_id, status, width, height, created_at) select $1, org_id, 'ready', 800, 1000, now() from events where id = $2",
        [poster, event.id],
      );

      expect(
        await isWholeWith(
          "description = repeat('x', 100), min_age = 5, languages = '{hi}', end_is_guess = false",
        ),
      ).toBe(false);
      expect(
        await isWholeWith('poster_id = $2, poster_width = 800, poster_height = 1000', poster),
      ).toBe(true);
      expect(await isWholeWith('end_is_guess = true')).toBe(false);
      expect(await isWholeWith("end_is_guess = false, description = repeat('x', 99)")).toBe(false);
      expect(await isWholeWith("description = repeat('x', 100), min_age = null")).toBe(false);
      expect(await isWholeWith('all_ages = true')).toBe(true);
    });
  });

  describe('of searches', () => {
    let tally: SearchTally;
    const anyone = () => new Client(t.http);
    const ask = async (query: Record<string, string>) => {
      const answer = await anyone().request('GET', `/v1/discover?${new URLSearchParams(query)}`);
      expect(answer.statusCode).toBe(200);
      return answer.json<{ nextCursor: string | null }>();
    };
    const rows = async () =>
      ownerQuery<{ day: string; words: string; times: number }>(
        'select day::text, words, times from empty_searches order by day, words',
      );
    beforeAll(() => {
      tally = t.app.get(SearchTally, { strict: false });
    });

    it('say what found nothing, by day and without who asked', async () => {
      const city = 'Bhuj-figures';
      for (const name of ['One', 'Two']) {
        await publishedEvent(
          organizer.api,
          { ...standingClub(20), city },
          { name, startsAt: inHours(100) },
          0,
        );
      }
      await tally.flush();
      const before = await tally.reportSince(t.clock.now());

      await ask({ q: 'Xylophone', city: 'Bangalore' });
      await ask({ city: 'bengaluru', q: 'the xylophone' });
      await ask({ q: 'asha@example.test' });
      await ask({}); // no question at all
      const { nextCursor } = await ask({ city, limit: '1' });
      await ask({ city, limit: '1', cursor: nextCursor! }); // the same search
      await tally.flush();
      await ask({ q: 'xylophone', city: 'Bengaluru' });
      await tally.flush();

      const { asked, foundNothing, missing } = await tally.reportSince(t.clock.now());
      expect([asked - before.asked, foundNothing - before.foundNothing]).toEqual([5, 4]);
      expect(missing).toContainEqual({ words: 'xylophone', city: 'Bengaluru', kind: '', times: 3 });
      expect(JSON.stringify(missing)).not.toContain('asha');
    });

    it('forget the words after 90 days', async () => {
      const dayBefore = (days: number) =>
        indiaDay(new Date(t.clock.now().getTime() - days * DAY_MS));
      t.clock.advance(86_400);
      await ownerQuery(
        "insert into empty_searches (day, words, city, kind, times) values ($1, 'too old', '', '', 1), ($2, 'just in time', '', '', 1)",
        [dayBefore(91), dayBefore(89)],
      );
      tally.record({ words: 'today', city: '', kind: '' }, 0);
      await tally.flush();
      const kept = (await rows()).map(({ words }) => words);
      expect([
        kept.includes('too old'),
        kept.includes('just in time'),
        kept.includes('today'),
      ]).toEqual([false, true, true]);
    });

    it('take only so many words from strangers, and go on counting those that are there', async () => {
      t.clock.advance(86_400);
      const day = indiaDay(t.clock.now());
      const today = async () => (await rows()).filter((row) => row.day === day);
      const search = (words: string) => tally.record({ words, city: '', kind: '' }, 0);

      for (let n = 0; n < 250; n++) {
        search(`invented ${String(n).padStart(3, '0')}`);
      }
      await tally.flush();
      expect(await today()).toHaveLength(200);

      await ownerQuery(
        "insert into empty_searches (day, words, city, kind, times) select $1, 'filled ' || n, '', '', 1 from generate_series(1, 1799) n",
        [day],
      );
      for (const words of ['a new one', 'another new one', 'invented 007']) {
        search(words);
      }
      await tally.flush();
      const full = await today();
      expect(full).toHaveLength(2_000);
      expect(full.find(({ words }) => words === 'invented 007')?.times).toBe(2);
    });

    it('are lost when they cannot be written, and what was looked for does not get into the log', async () => {
      t.clock.advance(86_400);
      const said: string[] = [];
      const log = Reflect.get(tally, 'log') as { warn(line: string): void };
      const { warn } = log;
      log.warn = (line) => void said.push(line);
      try {
        tally.record({ words: 'a secret\u0000wish', city: '', kind: '' }, 0); // Postgres takes no such letter
        await tally.flush();
      } finally {
        log.warn = warn;
      }
      expect(said).toHaveLength(1);
      expect(said[0]).toMatch(/^Searches of the last seconds were not counted: \w+$/);
    });
  });
});
