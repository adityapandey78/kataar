import { describe, expect, it } from 'vitest';
import type { EventDto } from '@/modules/catalog/dto/create-event.dto.js';
import { toBatches, toEventColumns } from '@/modules/catalog/helpers/event-columns.js';

const NOW = new Date('2026-08-01T10:00:00Z');
const REQUIRED = {
  venueId: '01920000-0000-7000-8000-000000000001',
  name: 'Monsoon Nights',
  startsAt: '2026-09-01T14:00:00Z',
  ticketTypes: [],
};
const OPTIONAL = [
  'description',
  'type',
  'suggestedType',
  'category',
  'minAge',
  'allAges',
  'languages',
  'terms',
  'level',
  'weather',
  'openingHours',
  'setting',
  'forChildren',
  'endsAt',
  'endIsGuess',
  'doorsAt',
  'holdTtlSeconds',
  'maxTicketsPerHold',
  'maxTicketsPerPerson',
  'salesOpenAt',
  'salesEndAt',
  'waitingRoom',
  'onExplore',
];

describe('toEventColumns', () => {
  it.each(['endIsGuess', 'waitingRoom', 'onExplore', 'allAges', 'languages'])(
    'reads null for %s like a field that was left out, because its column takes no null',
    (field) => {
      const sent = { ...REQUIRED, [field]: null } as unknown as EventDto;

      expect(toEventColumns(sent, NOW)).toEqual(toEventColumns(REQUIRED as EventDto, NOW));
    },
  );

  it('takes null for everything that may be left out', () => {
    const sent = { ...REQUIRED, ...Object.fromEntries(OPTIONAL.map((field) => [field, null])) };

    expect(toEventColumns(sent as unknown as EventDto, NOW)).toMatchObject({
      endIsGuess: false,
      waitingRoom: false,
      onExplore: true,
    });
  });
});

describe('toBatches', () => {
  it('reads null like a ticket type that has none', () => {
    expect(toBatches(null)).toEqual([]);
  });
});
