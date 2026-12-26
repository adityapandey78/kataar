import { describe, expect, it } from 'vitest';
import {
  toBuyerRows,
  robotCheckText,
  waitingTimesText,
} from '@/modules/shows/helpers/fairness-text';

describe('how many tickets each buyer has', () => {
  it('has a row for each number of tickets', () => {
    expect(
      toBuyerRows([
        { tickets: 1, buyers: 1200 },
        { tickets: 2, buyers: 1 },
      ]),
    ).toEqual([
      ['1 ticket', '1,200 buyers'],
      ['2 tickets', '1 buyer'],
    ]);
  });

  it('puts the few with many tickets together', () => {
    const byTickets = [1, 2, 3, 4, 5, 6, 40].map((tickets) => ({ tickets, buyers: 10 }));
    expect(toBuyerRows(byTickets).slice(-2)).toEqual([
      ['4 tickets', '10 buyers'],
      ['5 tickets or more', '30 buyers'],
    ]);
  });
});

it.each([
  [
    { asked: 1, through: 1, unchecked: 0 },
    '1 person came to the check for robots. Everyone got through.',
  ],
  [
    { asked: 40, through: 38, unchecked: 0 },
    '40 people came to the check for robots. 2 did not get through.',
  ],
  // Such numbers are counted to about one in a hundred
  [
    { asked: 12_000, through: 12_000, unchecked: 7 },
    'About 12,000 people came to the check for robots. Everyone got through. 7 were let in without it, because it did not answer.',
  ],
])('says of the check what became of the people: %o', (figures, words) => {
  expect(robotCheckText(figures)).toBe(words);
});

it.each([
  [
    'half and all',
    [
      { minutes: 0, people: 40 },
      { minutes: 4, people: 20 },
      { minutes: 30, people: 50 },
    ],
    'Half of those who came in from the draw did so within 5 minutes, and the last within 31 minutes.',
  ],
  [
    'nobody waited',
    [{ minutes: 0, people: 3 }],
    'Everyone of the draw who came in did so within 1 minute.',
  ],
  [
    'a tie counts as half',
    [
      { minutes: 0, people: 5 },
      { minutes: 9, people: 5 },
    ],
    'Half of those who came in from the draw did so within 1 minute, and the last within 10 minutes.',
  ],
])('says how long people waited: %s', (_what, waits, words) => {
  expect(waitingTimesText(waits)).toBe(words);
});
