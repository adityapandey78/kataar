import { describe, expect, it } from 'vitest';
import { listingCheck, type ListingFacts } from '../listing-check.ts';

const whole: ListingFacts = { type: 'stand-up', category: 'comedy', suggestedType: null, hasPoster: true, aboutLength: 100, address: 'MG Road', endIsSaid: true, ageIsSaid: true, languages: ['hi'] };
const missing = (facts: Partial<ListingFacts>) => listingCheck({ ...whole, ...facts }).filter(({ isDone }) => !isDone).map(({ point }) => point);

describe('the listing check', () => {
  it('has seven points, and none is missing when all is said', () => {
    expect([listingCheck(whole).length, missing({})]).toEqual([7, []]);
  });

  it.each([
    [{ type: null }, 'type'],
    [{ hasPoster: false }, 'poster'],
    [{ aboutLength: 99 }, 'about'],
    [{ address: null }, 'address'],
    [{ endIsSaid: false }, 'end'],
    [{ ageIsSaid: false }, 'age'],
    [{ languages: [] }, 'language'],
  ] as [Partial<ListingFacts>, string][])('misses what is not there: %o', (facts, point) => {
    expect(missing(facts)).toEqual([point]);
  });

  it('takes a word of the organizer for a type, when none of ours fits', () => {
    expect(missing({ type: null, category: 'other', suggestedType: 'Kite flying' })).toEqual([]);
  });

  it('asks no outing for its language', () => {
    for (const outing of [{ type: 'treks', category: 'outdoors' }, { type: 'runs-and-rides', category: 'sports' }] as const) {
      expect([listingCheck({ ...whole, ...outing, languages: [] }).length, missing({ ...outing, languages: [] })]).toEqual([6, []]);
    }
  });
});
