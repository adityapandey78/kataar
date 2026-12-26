import { describe, expect, it } from 'vitest';
import type { EventType } from '../../constants/event-types.ts';
import type { EventCategory } from '../../constants/event.ts';
import { categoryOfType } from '../event-types.ts';
import {
  isForChildren,
  isListOfOutings,
  isOuting,
  isUnderOutdoors,
  levelOf,
  levelsOf,
  settingOf,
  visitKindOf,
} from '../visit.ts';

const of = (type: EventType) => ({ type, category: categoryOfType(type) });
const without = (category: EventCategory) => ({ type: null, category });

describe('what a visitor does at an event', () => {
  it('follows from its type, also by the second place where people look for it', () => {
    expect(
      (['treks', 'runs-and-rides', 'cooking', 'childrens-camps'] as const).map((type) =>
        visitKindOf(of(type)),
      ),
    ).toEqual(Array(4).fill('take_part'));
    expect(
      (['art-and-photography', 'trade-fairs', 'fairs-and-markets'] as const).map((type) =>
        visitKindOf(of(type)),
      ),
    ).toEqual(Array(3).fill('drop_in'));
    expect(
      (['plays', 'garba', 'matches', 'food-festivals'] as const).map((type) =>
        visitKindOf(of(type)),
      ),
    ).toEqual(Array(4).fill('watch'));
  });

  it('follows from the category of an event that names no type', () => {
    expect(
      (['outdoors', 'workshop', 'exhibition', 'other'] as const).map((category) =>
        visitKindOf(without(category)),
      ),
    ).toEqual(['take_part', 'take_part', 'drop_in', 'watch']);
  });

  it('is an outing only out there', () => {
    expect([of('treks'), of('runs-and-rides'), of('cooking')].map(isOuting)).toEqual([
      true,
      true,
      false,
    ]);
  });
});

describe('how hard it is', () => {
  it('has four words for an outing, three for a class and none for a play', () => {
    expect(
      [of('treks'), of('cooking'), of('plays')].map((event) => levelsOf(event).length),
    ).toEqual([4, 3, 0]);
  });

  it('counts only with a word that its type has', () => {
    expect(levelOf({ ...of('treks'), level: 'easy' })).toBe('easy');
    // It was a class before, and its organizer has not said how hard the trek is
    expect(levelOf({ ...of('treks'), level: 'beginners' })).toBeNull();
    expect(levelOf({ ...of('plays'), level: 'easy' })).toBeNull();
  });
});

describe('Outdoors', () => {
  it('has an outing that says how hard it is and what happens in bad weather, and nothing else', () => {
    const ready = { level: 'easy', weather: 'may_move' } as const;
    expect(
      [of('treks'), of('runs-and-rides'), without('outdoors')].map((event) =>
        isUnderOutdoors({ ...event, ...ready }),
      ),
    ).toEqual([true, true, true]);
    expect(
      [{ level: null }, { weather: null }, { level: 'beginners' as const }].map((missing) =>
        isUnderOutdoors({ ...of('treks'), ...ready, ...missing }),
      ),
    ).toEqual([false, false, false]);
    expect(isUnderOutdoors({ ...of('plays'), ...ready })).toBe(false);
  });

  it('is a list of outings, and so is one of their types. A list of runs is one of a sport', () => {
    expect(
      [
        { category: 'outdoors' as const },
        { type: 'treks' as const },
        { category: 'outdoors' as const, type: 'runs-and-rides' as const },
      ].map(isListOfOutings),
    ).toEqual([true, true, true]);
    expect(
      [
        {},
        { category: null, type: null },
        { type: 'runs-and-rides' as const },
        { category: 'sports' as const },
      ].map(isListOfOutings),
    ).toEqual([false, false, false, false]);
  });
});

describe('what goes without saying', () => {
  it('is where a type is held, until its organizer says otherwise', () => {
    const said = { setting: null, forChildren: null };
    expect(
      [of('treks'), of('runs-and-rides'), of('stand-up'), of('garba')].map((event) =>
        settingOf({ ...event, ...said }),
      ),
    ).toEqual(['outdoors', 'outdoors', 'indoors', null]);
    expect(settingOf({ ...of('stand-up'), setting: 'both' })).toBe('both');
  });

  it('is that something made for children is for children', () => {
    expect(
      [of('childrens-theatre'), of('childrens-camps'), of('plays')].map((event) =>
        isForChildren({ ...event, forChildren: null }),
      ),
    ).toEqual([true, true, false]);
    expect([
      isForChildren({ ...of('plays'), forChildren: true }),
      isForChildren({ ...of('childrens-theatre'), forChildren: false }),
    ]).toEqual([true, false]);
  });

  it('is that nothing for adults is for children, whatever its organizer says', () => {
    const said = { ...of('plays'), forChildren: true };
    expect([5, 17, 18, 21].map((minAge) => isForChildren({ ...said, minAge }))).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});
