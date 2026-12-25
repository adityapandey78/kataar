import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_SEATS_PER_ROW, MAX_VENUE_CAPACITY, type Stage } from '@kataar/shared';
import { planSeats, validateVenueLayout } from '@/modules/catalog/domain/seat-layout.js';
import type { SectionSpec } from '@/modules/catalog/types/domain.js';
import { errorCode } from '@test/unit/domain-error.js';

const reserved = (name: string, rows: { label: string; seats: number }[]): SectionSpec => ({
  name,
  kind: 'reserved',
  rows,
});
const ga = (name: string, capacity: number): SectionSpec => ({
  name,
  kind: 'general_admission',
  capacity,
});
const at = { x: 0, y: 0, rotation: 0 };
const stage: Stage = { label: 'Stage', shape: 'rectangle', x: 0, y: -10, width: 20, depth: 6 };

describe('planSeats', () => {
  it('numbers seats from 1 within each row', () => {
    expect(
      planSeats([
        { label: 'A', seats: 3 },
        { label: 'B', seats: 2 },
      ]),
    ).toEqual([
      { rowLabel: 'A', seatNumber: 1 },
      { rowLabel: 'A', seatNumber: 2 },
      { rowLabel: 'A', seatNumber: 3 },
      { rowLabel: 'B', seatNumber: 1 },
      { rowLabel: 'B', seatNumber: 2 },
    ]);
  });

  it('produces exactly the requested number of unique seats for any valid rows', () => {
    const rows = fc.uniqueArray(
      fc.record({
        label: fc.stringMatching(/^[A-Z]{1,2}$/),
        seats: fc.integer({ min: 1, max: 40 }),
      }),
      { selector: (r) => r.label, minLength: 1, maxLength: 20 },
    );
    fc.assert(
      fc.property(rows, (rs) => {
        const seats = planSeats(rs);
        expect(seats).toHaveLength(rs.reduce((sum, r) => sum + r.seats, 0));
        expect(new Set(seats.map((seat) => `${seat.rowLabel}/${seat.seatNumber}`)).size).toBe(
          seats.length,
        );
      }),
    );
  });
});

describe('validateVenueLayout', () => {
  it('accepts a mix of reserved and general admission sections', () => {
    expect(() =>
      validateVenueLayout([reserved('Stalls', [{ label: 'A', seats: 10 }]), ga('Floor', 500)]),
    ).not.toThrow();
  });

  it('returns the total capacity', () => {
    expect(
      validateVenueLayout([
        reserved('Stalls', [
          { label: 'A', seats: 10 },
          { label: 'B', seats: 12 },
        ]),
        ga('Floor', 500),
      ]),
    ).toEqual({ capacity: 522 });
  });

  it.each([
    ['no sections', [], 'venue.no_sections'],
    [
      'duplicate section names, ignoring case and spaces',
      [ga('Floor', 10), ga(' floor ', 10)],
      'venue.duplicate_section',
    ],
    ['a blank section name', [ga('  ', 10)], 'venue.section_name_required'],
    ['a reserved section without rows', [reserved('Stalls', [])], 'venue.section_without_rows'],
    [
      'duplicate row labels in a section',
      [
        reserved('Stalls', [
          { label: 'A', seats: 5 },
          { label: 'a', seats: 5 },
        ]),
      ],
      'venue.duplicate_row',
    ],
    [
      'a row with no seats',
      [reserved('Stalls', [{ label: 'A', seats: 0 }])],
      'venue.invalid_row_size',
    ],
    [
      'a row longer than the maximum',
      [reserved('Stalls', [{ label: 'A', seats: MAX_SEATS_PER_ROW + 1 }])],
      'venue.invalid_row_size',
    ],
    [
      'a fractional seat count',
      [reserved('Stalls', [{ label: 'A', seats: 2.5 }])],
      'venue.invalid_row_size',
    ],
    ['general admission with no capacity', [ga('Floor', 0)], 'venue.invalid_capacity'],
    ['general admission with a fractional capacity', [ga('Floor', 10.5)], 'venue.invalid_capacity'],
    [
      'a venue over the maximum capacity',
      [ga('Floor', MAX_VENUE_CAPACITY), ga('Lawn', 1)],
      'venue.too_large',
    ],
  ] as [string, SectionSpec[], string][])('rejects %s', (_case, sections, code) => {
    expect(errorCode(() => validateVenueLayout(sections))).toBe(code);
  });
});

describe('a venue map', () => {
  const stalls = reserved('Stalls', [
    { label: 'A', seats: 10 },
    { label: 'B', seats: 12 },
  ]);
  const floor = ga('Floor', 500);

  it('accepts a venue with every section placed, straight or curved', () => {
    const sections = [
      { ...stalls, placement: { ...at, curveRadius: 20 } },
      { ...floor, placement: { ...at, width: 30, depth: 10 } },
    ];
    expect(() => validateVenueLayout(sections, stage)).not.toThrow();
    expect(() => validateVenueLayout(sections)).not.toThrow();
  });

  it.each([
    [
      'only some sections placed',
      [{ ...stalls, placement: at }, floor],
      undefined,
      'venue.map_incomplete',
    ],
    ['a stage without placed sections', [stalls, floor], stage, 'venue.map_incomplete'],
    [
      'a standing section without a size',
      [{ ...floor, placement: at }],
      undefined,
      'venue.invalid_placement',
    ],
    [
      'a size on a reserved section, whose rows already give it',
      [{ ...stalls, placement: { ...at, width: 5, depth: 5 } }],
      undefined,
      'venue.invalid_placement',
    ],
    [
      'a row that would wrap around past its own start',
      [{ ...stalls, placement: { ...at, curveRadius: 1 } }],
      undefined,
      'venue.invalid_placement',
    ],
  ] as [string, SectionSpec[], Stage | undefined, string][])(
    'rejects %s',
    (_case, sections, givenStage, code) => {
      expect(errorCode(() => validateVenueLayout(sections, givenStage))).toBe(code);
    },
  );
});
