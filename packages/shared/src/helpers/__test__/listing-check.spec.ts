import { describe, expect, it } from 'vitest';
import { EVENT_TYPES } from '../../constants/event-types.ts';
import { LEVELS, WEATHER_PLANS } from '../../constants/visit.ts';
import type { ListingFacts } from '../../types/helpers.ts';
import { categoryOfType } from '../event-types.ts';
import { listingCheck } from '../listing-check.ts';
import { isOuting, isUnderOutdoors } from '../visit.ts';

const whole: ListingFacts = {
  type: 'stand-up',
  category: 'comedy',
  suggestedType: null,
  hasPoster: true,
  aboutLength: 100,
  address: 'MG Road',
  endIsSaid: true,
  ageIsSaid: true,
  languages: ['hi'],
  level: null,
  weather: null,
};
const missing = (facts: Partial<ListingFacts>) =>
  listingCheck({ ...whole, ...facts })
    .filter(({ isDone }) => !isDone)
    .map(({ point }) => point);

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

  it('asks an outing how hard it is and what happens in bad weather, and not for its language', () => {
    for (const outing of [
      { type: 'treks', category: 'outdoors' },
      { type: 'runs-and-rides', category: 'sports' },
    ] as const) {
      expect([
        listingCheck({ ...whole, ...outing, languages: [] }).length,
        missing({ ...outing, languages: [] }),
      ]).toEqual([8, ['level', 'weather']]);
      expect(missing({ ...outing, languages: [], level: 'easy', weather: 'goes_ahead' })).toEqual(
        [],
      );
      // Chosen when it was still a class
      expect(missing({ ...outing, level: 'beginners', weather: 'goes_ahead' })).toEqual(['level']);
    }
  });

  it('misses nothing about an outing exactly when that stands under Outdoors, whatever its type', () => {
    for (const kind of EVENT_TYPES.map((type) => ({ type, category: categoryOfType(type) })).filter(
      isOuting,
    )) {
      for (const level of [null, ...LEVELS]) {
        for (const weather of [null, ...WEATHER_PLANS]) {
          expect([
            kind.type,
            level,
            weather,
            missing({ ...kind, level, weather }).length === 0,
          ]).toEqual([kind.type, level, weather, isUnderOutdoors({ ...kind, level, weather })]);
        }
      }
    }
  });
});
