import { expect, it } from 'vitest';
import { monthsOf } from '../counts.ts';

const NOW = new Date('2026-12-26T12:00:00Z');
const months = (startsAt: string, endsAt: string | null) =>
  monthsOf({ startsAt: new Date(startsAt), details: { endsAt } }, NOW);

it('names every month that a festival touches', () => {
  expect(months('2027-01-20T12:00:00Z', null)).toEqual(['2027-01']);
  expect(months('2027-01-20T12:00:00Z', '2027-03-05T12:00:00Z')).toEqual([
    '2027-01',
    '2027-02',
    '2027-03',
  ]);
});

it('leaves out the months before today, and one that only its last night reaches', () => {
  expect(months('2026-11-01T12:00:00Z', '2027-01-05T12:00:00Z')).toEqual(['2026-12', '2027-01']);
  // Until 2 am in India on the first of February
  expect(months('2027-01-31T14:00:00Z', '2027-01-31T20:30:00Z')).toEqual(['2027-01']);
});
