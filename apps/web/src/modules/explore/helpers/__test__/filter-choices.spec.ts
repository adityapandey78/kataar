import { describe, expect, it } from 'vitest';
import {
  hasChildrenChoice,
  languageChoices,
  priceChoices,
  settingChoices,
  typeChoices,
} from '@/modules/explore/helpers/filter-choices';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import type { Counts, Filters } from '@/modules/explore/types/explore';

const counts = (more: Partial<Counts> = {}): Counts => ({
  total: 50,
  cities: [],
  categories: [],
  types: [],
  languages: [],
  settings: [],
  forChildren: 0,
  months: [],
  prices: { lowestMinor: 0, highestMinor: 300_000 },
  ...more,
});
const filters = (more: Partial<Filters>): Filters => ({ ...NO_FILTERS, ...more });

describe('what can be chosen', () => {
  it('leaves out a price that every event stays under, or none', () => {
    expect(priceChoices(counts(), null)).toEqual(['free', '500', '1000', '2500']);
    expect(
      priceChoices(counts({ prices: { lowestMinor: 40_000, highestMinor: 90_000 } }), null),
    ).toEqual(['500']);
    expect(priceChoices(counts({ prices: { lowestMinor: 0, highestMinor: 0 } }), null)).toEqual([]);
    expect(priceChoices(counts({ prices: { lowestMinor: 0, highestMinor: 0 } }), '500')).toEqual([
      '500',
    ]);
    expect(priceChoices(null, null)).toHaveLength(4);
  });

  it('leaves out languages when there is one for everything', () => {
    const hindi = { language: 'hi' as const, events: 50 };
    expect(languageChoices(counts({ languages: [hindi] }), NO_FILTERS)).toEqual([]);
    expect(languageChoices(counts({ languages: [{ ...hindi, events: 20 }] }), NO_FILTERS)).toEqual([
      'hi',
    ]);
    // Nobody chooses a trek by it
    expect(
      languageChoices(
        counts({ languages: [{ ...hindi, events: 20 }] }),
        filters({ type: 'treks' }),
      ),
    ).toEqual([]);
    expect(
      languageChoices(
        counts({ languages: [hindi, { language: 'mr', events: 2 }] }),
        filters({ language: 'ta' }),
      ),
    ).toEqual(['ta', 'hi', 'mr']);
  });

  it('leaves out children and places where every event is the same, unless they are chosen', () => {
    expect(
      [0, 1, 50].map((forChildren) => hasChildrenChoice(counts({ forChildren }), false)),
    ).toEqual([false, true, false]);
    expect(hasChildrenChoice(counts({ total: 2, forChildren: 2 }), true)).toBe(true);
    const held = (indoors: number, outdoors: number) =>
      counts({
        settings: [
          { setting: 'indoors', events: indoors },
          { setting: 'outdoors', events: outdoors },
        ],
      });
    expect(settingChoices(held(20, 30), null)).toEqual(['indoors', 'outdoors']);
    expect(settingChoices(held(50, 3), null)).toEqual(['indoors', 'outdoors']);
    expect(
      settingChoices(counts({ settings: [{ setting: 'outdoors', events: 50 }] }), null),
    ).toEqual([]);
    expect(
      settingChoices(counts({ settings: [{ setting: 'outdoors', events: 4 }] }), null),
    ).toEqual(['outdoors']);
    expect(settingChoices(counts(), 'indoors')).toEqual(['indoors']);
    expect(settingChoices(null, null)).toEqual([]);
  });

  it('has the types of a category once two of them have three events, those of a second category too', () => {
    const types = [
      { type: 'garba' as const, events: 9 },
      { type: 'social-dance' as const, events: 3 },
      { type: 'treks' as const, events: 30 },
    ];
    const labels = (more: Partial<Filters>, found = types) =>
      typeChoices(filters(more), counts({ types: found })).map(({ type }) => type);
    expect(labels({ category: 'dance' })).toEqual(['garba', 'social-dance']);
    expect(labels({ type: 'social-dance' })).toEqual(['garba', 'social-dance']);
    expect(labels({ category: 'outdoors' })).toEqual([]);
    expect(labels({})).toEqual([]);
  });
});
