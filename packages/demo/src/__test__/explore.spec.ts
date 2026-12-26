import { describe, expect, it } from 'vitest';
import {
  DAY_MS,
  type Discovery,
  type EventDetails,
  HOUR_MS,
  indiaDay,
  type Json,
  type Shelves,
  startOfIndiaDay,
  type Suggestions,
} from '@kataar/shared';
import { SIDE } from '../index.ts';
import { PLACES, RECORDED_AT } from '../recording.ts';
import { buyer, Visitor } from './visitor.ts';

const discover = (question: string) => buyer().get<Json<Discovery>>(`/v1/discover?${question}`);

describe('Explore', () => {
  it('gives all of it in pages, without an event twice', async () => {
    const visitor = buyer();
    const seen = new Set<string>();
    let cursor: string | null = '0';
    let total = 0;
    while (cursor !== null) {
      const page: Json<Discovery> = await visitor.get(`/v1/discover?limit=100&cursor=${cursor}`);
      page.events.forEach(({ id }) => seen.add(id));
      total ||= page.counts?.total ?? 0;
      cursor = page.nextCursor;
    }
    expect(total).toBeGreaterThan(500);
    expect(seen.size).toBe(total);
  });

  it('counts what a press on any choice then shows', async () => {
    const { counts } = await discover('q=mumbai');
    const { cities, categories, types, languages, settings, forChildren } = counts!;
    const choices = [
      ...categories.map(({ category, events }) => [`category=${category}`, events] as const),
      ...types.map(({ type, events }) => [`type=${type}`, events] as const),
      ...languages.map(({ language, events }) => [`language=${language}`, events] as const),
      ...settings.map(({ setting, events }) => [`setting=${setting}`, events] as const),
      ...cities.map(({ name, events }) => [`city=${encodeURIComponent(name)}`, events] as const),
      ['forChildren=true', forChildren] as const,
    ];
    expect(new Set(choices.map(([choice]) => choice.split('=')[0]))).toHaveProperty('size', 6);
    for (const [choice, events] of choices) {
      const chosen = await discover(`q=mumbai&${choice}`);
      expect({ choice, events: chosen.counts!.total }).toEqual({ choice, events });
      expect(events).toBeLessThanOrEqual(counts!.total);
    }
    // Each of them leaves something out, or it would be no choice
    expect(choices.some(([, events]) => events < counts!.total / 2)).toBe(true);
  });

  it('puts them in the order that somebody asks for', async () => {
    const isSorted = (values: number[]) =>
      values.every((value, n) => n === 0 || values[n - 1]! <= value);
    const { events: soonest, days, now } = await discover('limit=100');
    const starts = soonest
      .map(({ startsAt }) => Date.parse(startsAt))
      .filter((startsAt) => startsAt > Date.parse(now));
    expect(starts.length).toBeGreaterThan(50);
    expect(isSorted(starts)).toBe(true);
    expect(days!.reduce((sum, { shown }) => sum + shown, 0)).toBe(soonest.length);

    const { events: cheapest } = await discover('sort=price&limit=100');
    expect(isSorted(cheapest.map((event) => event.cheapest.priceMinor))).toBe(true);
    expect(cheapest.map(({ id }) => id)).not.toEqual(soonest.map(({ id }) => id));

    const { events: newest } = await discover('sort=new');
    expect(newest.slice(0, 5).map(({ id }) => id)).toEqual(PLACES.newest.slice(0, 5));
  });

  it('keeps to the days and the level that somebody asks for', async () => {
    const from = new Date(
      Date.parse(startOfIndiaDay(indiaDay(RECORDED_AT)).toISOString()) + 7 * DAY_MS,
    );
    const to = new Date(from.getTime() + DAY_MS);
    const { events, counts } = await discover(
      `from=${from.toISOString()}&to=${to.toISOString()}&limit=100`,
    );
    expect(counts!.total).toBeGreaterThan(5);
    for (const { startsAt, endsAt } of events) {
      expect(Date.parse(startsAt)).toBeLessThan(to.getTime());
      expect(Date.parse(endsAt ?? startsAt)).toBeGreaterThanOrEqual(from.getTime());
    }

    const easy = await discover('category=outdoors&level=easy&limit=100');
    const all = await discover('category=outdoors');
    expect(easy.counts!.total).toBeGreaterThan(0);
    expect(easy.counts!.total).toBeLessThan(all.counts!.total);
    for (const { id, store } of easy.events) {
      const details = await buyer().get<Json<EventDetails>>(`/v1/store/${store.slug}/events/${id}`);
      expect(details.level).toBe('easy');
    }
  });

  it('finds a kind, a city and a price that somebody asks for', async () => {
    const found = await buyer().get<Json<Discovery>>(
      '/v1/discover?q=comedy%20mumbai&maxPriceMinor=50000&limit=100',
    );
    expect(found.events.length).toBeGreaterThan(0);
    for (const { venue, cheapest } of found.events) {
      expect(venue.city).toBe('Mumbai');
      expect(cheapest.priceMinor).toBeLessThanOrEqual(50_000);
    }
  });

  it('fills every shelf for all of India, and no event stands on two', async () => {
    const shelves = await buyer().get<Json<Shelves>>('/v1/discover/shelves');
    const { weekend, picked, affordable, forChildren, nextWeekend, fresh, festivals, outdoors } =
      shelves;
    const lists = [
      weekend!.days.flatMap(({ events }) => events),
      picked,
      affordable,
      forChildren,
      nextWeekend,
      fresh,
      festivals,
      outdoors,
    ];
    for (const list of lists) {
      expect(list.length).toBeGreaterThanOrEqual(4);
    }
    const ids = lists.flat().map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('names a language in a city that has one', async () => {
    const { inLanguage } = await buyer().get<Json<Shelves>>('/v1/discover/shelves?city=Mumbai');
    expect(inLanguage?.language).toBe('mr');
  });

  it('suggests while somebody types', async () => {
    const { cities, kinds, events } = await buyer().get<Json<Suggestions>>(
      '/v1/discover/suggestions?q=mum',
    );
    expect(cities[0]?.name).toBe('Mumbai');
    expect(kinds.length + events.length).toBeGreaterThan(0);
  });

  it.each([1, 5, 30])(
    'has something on each shelf also %i weeks after the recording',
    async (weeks) => {
      const later = new Date(RECORDED_AT.getTime() + weeks * 7 * 24 * HOUR_MS + HOUR_MS);
      const { weekend, affordable } = await new Visitor(null, later).get<Json<Shelves>>(
        '/v1/discover/shelves',
      );
      expect(weekend!.days[0]!.events.length).toBeGreaterThan(0);
      expect(affordable.length).toBeGreaterThanOrEqual(4);
      const { events } = await new Visitor(null, later).get<Json<Discovery>>(
        '/v1/discover?limit=5',
      );
      expect(events.every(({ endsAt, startsAt }) => new Date(endsAt ?? startsAt) > later)).toBe(
        true,
      );
    },
  );

  // Two days later much has begun and sales have opened. The last one is right before everything moves on by a week
  it.each([2 * DAY_MS, 7 * DAY_MS - 4 * HOUR_MS])(
    'leaves out what is over, and sells what has opened since, %i ms after the recording',
    async (later) => {
      const visitor = new Visitor(SIDE.BUYER, new Date(RECORDED_AT.getTime() + later));
      const isAhead = (moment: string | null) => moment !== null && new Date(moment) > visitor.now;
      let cursor: string | null = '0';
      while (cursor !== null) {
        const page: Json<Discovery> = await visitor.get(`/v1/discover?limit=100&cursor=${cursor}`);
        for (const { name, startsAt, endsAt, salesOpenAt } of page.events) {
          const lastsDays = Date.parse(endsAt ?? startsAt) - Date.parse(startsAt) > DAY_MS;
          expect({ name, isOn: isAhead(lastsDays ? endsAt : startsAt) }).toEqual({
            name,
            isOn: true,
          });
          expect(salesOpenAt === null || isAhead(salesOpenAt)).toBe(true);
        }
        cursor = page.nextCursor;
      }
    },
  );
});
