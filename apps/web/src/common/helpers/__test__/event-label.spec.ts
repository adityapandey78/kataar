import { expect, it } from 'vitest';
import { EVENT_TYPES, TYPE_NAMES } from '@kataar/shared';
import { findCategory, eventTypeLabel } from '@/common/helpers/event-label';

it('calls an event by its type, and by its category when it never said', () => {
  expect(eventTypeLabel({ type: 'treks', category: 'outdoors' })).toBe('Trek');
  expect(eventTypeLabel({ type: null, category: 'music' })).toBe('Concert');
  expect(eventTypeLabel({ type: null, category: 'other' })).toBe('Event');
});

it('falls back to the category for a type that this page is too old to know, and to "Event" for such a category', () => {
  expect(eventTypeLabel({ type: 'kite-flying' as 'treks', category: 'outdoors' })).toBe(
    'Outdoor activity',
  );
  expect(eventTypeLabel({ type: 'moon-walks' as 'treks', category: 'space' as 'outdoors' })).toBe(
    'Event',
  );
  expect(findCategory('space' as 'outdoors').many).toBe('Other events');
});

it('has labels that fit on a card', () => {
  expect(EVENT_TYPES.filter((type) => TYPE_NAMES[type].one.length > 24)).toEqual([]);
});
