import { describe, expect, it } from 'vitest';
import { EXPLORE_STATES } from '@kataar/shared';
import { exploreWords } from '@/modules/shows/helpers/explore-words';

describe('where an event stands with Explore', () => {
  it('gives the reason in the words of Kataar', () => {
    expect(exploreWords({ state: 'taken_off', reason: 'The venue does not know about it.' }, 'Music').text).toMatch(/^The venue does not know about it\. Your link/);
    expect(exploreWords({ state: 'not_yet', reason: 'Nobody answered.' }, 'Music').text).toMatch(/^Nobody answered\. Answer our email/);
  });

  it('names a place only for an event that is there', () => {
    const named = EXPLORE_STATES.filter((state) => exploreWords({ state, reason: null }, 'Music').text.includes('under Music'));
    expect(named).toEqual(['shown']);
  });

  it('says that the link works, whenever Kataar keeps it off', () => {
    for (const state of ['waiting', 'not_yet', 'taken_off'] as const) expect(exploreWords({ state, reason: 'Why.' }, null).text).toMatch(/link/);
  });
});
