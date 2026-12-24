import { expect, it } from 'vitest';
import { EVENT_TYPES } from '@kataar/shared';
import { TYPES } from '@/common/constants/event-types';
import { categoryOf, labelOf } from '@/common/helpers/event-label';

it('calls an event by its type, and by its category when it never said', () => {
  expect(labelOf({ type: 'treks', category: 'outdoors' })).toBe('Trek');
  expect(labelOf({ type: null, category: 'music' })).toBe('Concert');
  expect(labelOf({ type: null, category: 'other' })).toBe('Event');
});

it('falls back to the category for a type that this page is too old to know, and to "Event" for such a category', () => {
  expect(labelOf({ type: 'kite-flying' as 'treks', category: 'outdoors' })).toBe('Outdoor activity');
  expect(labelOf({ type: 'moon-walks' as 'treks', category: 'space' as 'outdoors' })).toBe('Event');
  expect(categoryOf('space' as 'outdoors').many).toBe('Other events');
});

it('has labels that fit on a card', () => {
  expect(EVENT_TYPES.filter((type) => TYPES[type].one.length > 24)).toEqual([]);
});
