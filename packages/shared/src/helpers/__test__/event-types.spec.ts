import { describe, expect, it } from 'vitest';
import { EVENT_CATEGORIES } from '../../constants/event.ts';
import { EVENT_TYPES } from '../../constants/event-types.ts';
import { alsoShownIn, categoryOfType } from '../event-types.ts';

describe('what an event can be', () => {
  it('has every type once, as a word an address can hold, that no category has', () => {
    expect(new Set(EVENT_TYPES).size).toBe(EVENT_TYPES.length);
    expect(EVENT_TYPES.filter((type) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(type))).toEqual([]);
    expect(
      EVENT_TYPES.filter((type) => (EVENT_CATEGORIES as readonly string[]).includes(type)),
    ).toEqual([]);
  });

  it('knows the category of a type', () => {
    expect(categoryOfType('treks')).toBe('outdoors');
    expect(categoryOfType('garba')).toBe('festival');
    expect(EVENT_TYPES.filter((type) => !EVENT_CATEGORIES.includes(categoryOfType(type)))).toEqual(
      [],
    );
  });

  it('gives every category a type, but not "other"', () => {
    const used = new Set(EVENT_TYPES.map(categoryOfType));
    expect(EVENT_CATEGORIES.filter((category) => !used.has(category))).toEqual(['other']);
  });

  it('shows some types in a second category, which is never their own', () => {
    expect(alsoShownIn('dance')).toEqual(['garba']);
    expect(alsoShownIn('food')).toEqual(['food-festivals', 'cooking']);
    expect(alsoShownIn('comedy')).toEqual([]);
    for (const category of EVENT_CATEGORIES) {
      expect(alsoShownIn(category).map(categoryOfType)).not.toContain(category);
    }
  });
});
