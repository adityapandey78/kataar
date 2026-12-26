import { describe, expect, it } from 'vitest';
import { toReportText } from '@/operator/helpers/numbers.js';

const nothing = {
  sold: 0,
  fromExplore: 0,
  searches: { asked: 0, foundNothing: 0, missing: [] },
  listings: { listed: 0, whole: 0 },
  words: [],
};

describe('the numbers of Explore', () => {
  it('are whole sentences, with a share beside each part', () => {
    const text = toReportText({
      sold: 40,
      fromExplore: 5,
      searches: {
        asked: 200,
        foundNothing: 9,
        missing: [
          { words: 'pottery', city: 'Bengaluru', kind: '', times: 6 },
          { words: '', city: 'Pune', kind: 'treks', times: 3 },
        ],
      },
      listings: { listed: 10, whole: 8 },
      words: [{ word: 'Kite flying', events: 2 }],
    });
    expect(text.split('\n')).toEqual([
      'The last four weeks',
      'Tickets got online: 40, of which 5 (13%) began on Explore',
      'Searches: 200, of which 9 (5%) found nothing',
      'On Explore now: 10, of which 8 (80%) have all that the listing check asks for',
      '',
      'Looked for and not found',
      '  6  pottery, Bengaluru',
      '  3  (no words), treks, Pune',
      '',
      'What organizers call what fits no type',
      '  2  Kite flying',
    ]);
  });

  it('are no division by nothing', () => {
    expect(toReportText(nothing)).toContain('Tickets got online: 0, of which 0 began on Explore');
  });
});
