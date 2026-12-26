import { describe, expect, it } from 'vitest';
import {
  validateTicketTypes,
  resolveSectionLimits,
} from '@/modules/catalog/domain/event-sections.js';
import type { TicketTypeSpec } from '@/modules/catalog/types/domain.js';
import { errorCode } from '@test/unit/domain-error.js';

const tt = (
  name: string,
  sectionIds: string[],
  priceMinor = 150_000,
  currency = 'INR',
): TicketTypeSpec => ({
  name,
  priceMinor,
  currency,
  sectionIds,
});

describe('validateTicketTypes', () => {
  const venueSections = ['s-gold', 's-silver', 's-floor'];

  it('accepts ticket types that price every section exactly once', () => {
    expect(() =>
      validateTicketTypes(venueSections, [
        tt('Gold', ['s-gold']),
        tt('Rest', ['s-silver', 's-floor']),
      ]),
    ).not.toThrow();
  });

  it.each([
    ['no ticket types', [], 'event.no_ticket_types'],
    ['a section left unpriced', [tt('Gold', ['s-gold', 's-silver'])], 'event.section_unassigned'],
    [
      'a section priced twice',
      [tt('A', venueSections), tt('B', ['s-gold'])],
      'event.section_assigned_twice',
    ],
    [
      'a section from another venue',
      [tt('A', [...venueSections, 's-elsewhere'])],
      'event.unknown_section',
    ],
    [
      'a ticket type without sections',
      [tt('A', venueSections), tt('Empty', [])],
      'event.ticket_type_without_sections',
    ],
    [
      'duplicate ticket type names',
      [tt('Gold', ['s-gold']), tt('gold ', ['s-silver', 's-floor'])],
      'event.duplicate_ticket_type',
    ],
    ['a negative price', [tt('A', venueSections, -1)], 'event.invalid_price'],
    ['a fractional price', [tt('A', venueSections, 10.5)], 'event.invalid_price'],
    [
      'an unsafe integer price',
      [tt('A', venueSections, Number.MAX_SAFE_INTEGER + 2)],
      'event.invalid_price',
    ],
    ['a lowercase currency', [tt('A', venueSections, 100, 'inr')], 'event.invalid_currency'],
    [
      'mixed currencies',
      [tt('A', ['s-gold'], 100, 'INR'), tt('B', ['s-silver', 's-floor'], 100, 'USD')],
      'event.mixed_currencies',
    ],
  ] as [string, TicketTypeSpec[], string][])('rejects %s', (_case, ticketTypes, code) => {
    expect(errorCode(() => validateTicketTypes(venueSections, ticketTypes))).toBe(code);
  });

  it('allows free tickets', () => {
    expect(() => validateTicketTypes(['s-1'], [tt('Free', ['s-1'], 0)])).not.toThrow();
  });
});

describe('fewer places than the venue has', () => {
  const sections = [
    { id: 'stalls', kind: 'reserved' as const, capacity: 100 },
    { id: 'floor', kind: 'general_admission' as const, capacity: 300 },
    { id: 'balcony', kind: 'general_admission' as const, capacity: 50 },
  ];

  it('add up to what the event sells, and none at all is the whole venue', () => {
    expect(resolveSectionLimits(sections, [{ sectionId: 'floor', places: 20 }])).toEqual({
      limits: [{ sectionId: 'floor', places: 20 }],
      capacity: 170,
    });
    expect(resolveSectionLimits(sections, [])).toEqual({ limits: [], capacity: null });
    expect(resolveSectionLimits(sections, [{ sectionId: 'floor', places: 300 }])).toEqual({
      limits: [],
      capacity: null,
    });
  });

  it('are of standing sections of this venue, each once', () => {
    expect(
      errorCode(() => resolveSectionLimits(sections, [{ sectionId: 'stalls', places: 20 }])),
    ).toBe('event.limit_not_standing');
    expect(
      errorCode(() => resolveSectionLimits(sections, [{ sectionId: 'floor', places: 301 }])),
    ).toBe('event.limit_too_high');
    expect(
      errorCode(() => resolveSectionLimits(sections, [{ sectionId: 'elsewhere', places: 1 }])),
    ).toBe('event.unknown_section');
    expect(
      errorCode(() =>
        resolveSectionLimits(sections, [
          { sectionId: 'floor', places: 1 },
          { sectionId: 'floor', places: 2 },
        ]),
      ),
    ).toBe('event.section_limited_twice');
  });
});
