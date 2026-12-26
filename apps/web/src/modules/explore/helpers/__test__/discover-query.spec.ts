import { describe, expect, it } from 'vitest';
import { discoverQuery } from '@/modules/explore/helpers/discover-query';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import type { Filters } from '@/modules/explore/types/explore';

/** Wednesday 23 December 2026, half past midnight in India, where it is still Tuesday in UTC. */
const WEDNESDAY = Date.parse('2026-12-22T19:00:00Z');
const asked = (filters: Partial<Filters>) =>
  Object.fromEntries(new URLSearchParams(discoverQuery({ ...NO_FILTERS, ...filters }, WEDNESDAY)));

describe('discoverQuery', () => {
  it('asks for the soonest events when nothing is set', () => {
    expect(asked({})).toEqual({ limit: '24', sort: 'soonest', perDay: '6' });
  });

  it('asks for a few events of each day, and for all of them when it is about one day or not by date', () => {
    const { language, perDay } = asked({ language: 'mr', when: 'week' });
    expect([language, perDay]).toEqual(['mr', '6']);
    for (const filters of [
      { when: 'today' },
      { when: { from: '2027-01-10', to: '2027-01-10' } },
      { sort: 'price' },
    ] as const) {
      expect(asked(filters)).not.toHaveProperty('perDay');
    }
  });

  it('ends a range at the start of the day after, in India', () => {
    expect(asked({ when: { from: '2027-01-10', to: '2027-01-12' } })).toMatchObject({
      from: '2027-01-09T18:30:00.000Z',
      to: '2027-01-12T18:30:00.000Z',
    });
  });

  it('asks for the kind and the city', () => {
    expect(asked({ type: 'treks', city: 'Pune' })).toMatchObject({ type: 'treks', city: 'Pune' });
    expect(asked({ category: 'comedy' })).toMatchObject({ category: 'comedy' });
  });

  it('asks for what is about the person: a place, children, how hard', () => {
    expect(
      asked({ setting: 'indoors', forChildren: true, level: 'fitness', picked: true }),
    ).toMatchObject({ setting: 'indoors', forChildren: 'true', level: 'fitness', picked: 'true' });
  });

  it('asks for all outings and all festivals, which stand by weekend and by month', () => {
    for (const filters of [
      { category: 'outdoors' },
      { type: 'camping' },
      { category: 'festival' },
    ] as const) {
      expect(asked(filters)).not.toHaveProperty('perDay');
    }
    expect(asked({ type: 'garba' })).toHaveProperty('perDay');
  });

  it('sends prices in paise, and free as 0', () => {
    expect(asked({ price: '2500' })).toMatchObject({ maxPriceMinor: '250000' });
    expect(asked({ price: 'free' })).toMatchObject({ maxPriceMinor: '0' });
  });
});
