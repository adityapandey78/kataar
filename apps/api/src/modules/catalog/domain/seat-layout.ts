import { DomainError } from '../../../common/errors/domain-error.js';

export const MAX_SEATS_PER_ROW = 200;
export const MAX_VENUE_CAPACITY = 200_000;

export interface RowSpec {
  label: string;
  seats: number;
}

/**
 * Where a section sits on the venue map. One unit is the width of a seat; y grows downward, as on a screen.
 * The seats' own positions follow from the rows, so a stadium's map stays a few numbers per section.
 */
export interface Placement {
  /** The middle of the front row. */
  x: number;
  y: number;
  /** Clockwise degrees. At 0 the section faces up the map, with its rows going down. */
  rotation: number;
  /** Rows bend around a point this far in front of the first row. Straight when absent. */
  curveRadius?: number | undefined;
  /** The size of a standing section. */
  width?: number | undefined;
  depth?: number | undefined;
}

/** What everyone faces: a stage, a field, a ring. `x` and `y` are its centre. */
export interface StageSpec {
  label: string;
  shape: 'rectangle' | 'ellipse';
  x: number;
  y: number;
  width: number;
  depth: number;
}

export type SectionSpec = { name: string; placement?: Placement | undefined } & (
  | { kind: 'reserved'; rows: RowSpec[] }
  | { kind: 'general_admission'; capacity: number }
);

export interface PlannedSeat {
  rowLabel: string;
  seatNumber: number;
}

const normalizeName = (name: string) => name.trim().toLowerCase();

/** Expands rows into individual seats, numbered from 1 within each row. */
export function planSeats(rows: RowSpec[]): PlannedSeat[] {
  return rows.flatMap((row) =>
    Array.from({ length: row.seats }, (_, index) => ({ rowLabel: row.label, seatNumber: index + 1 })),
  );
}

export function sectionCapacity(section: SectionSpec): number {
  return section.kind === 'reserved' ? section.rows.reduce((sum, row) => sum + row.seats, 0) : section.capacity;
}

/** Checks a venue's sections, and its map if it has one, and returns its total capacity. */
export function validateVenueLayout(sections: SectionSpec[], stage?: StageSpec): { capacity: number } {
  if (sections.length === 0) throw new DomainError('venue.no_sections', 'A venue needs at least one section');

  const names = new Set<string>();
  for (const section of sections) {
    const name = normalizeName(section.name);
    if (!name) throw new DomainError('venue.section_name_required', 'Every section needs a name');
    if (names.has(name)) {
      throw new DomainError('venue.duplicate_section', `Section "${section.name.trim()}" appears twice`);
    }
    names.add(name);
    validateSection(section);
  }

  const capacity = sections.reduce((sum, section) => sum + sectionCapacity(section), 0);
  if (capacity > MAX_VENUE_CAPACITY) {
    throw new DomainError('venue.too_large', `A venue can hold at most ${MAX_VENUE_CAPACITY} people`);
  }
  validateMap(sections, stage);
  return { capacity };
}

/** A map is optional, but half a map would hide sections from buyers. */
function validateMap(sections: SectionSpec[], stage: StageSpec | undefined): void {
  const placed = sections.filter((section) => section.placement).length;
  if (placed === 0 && !stage) return;
  if (placed < sections.length) throw new DomainError('venue.map_incomplete', 'Place every section on the map, or none');
  for (const section of sections) validatePlacement(section);
}

function validatePlacement(section: SectionSpec): void {
  const { width, depth, curveRadius } = section.placement ?? {};
  switch (section.kind) {
    case 'general_admission':
      if (!width || !depth) throw new DomainError('venue.invalid_placement', `Standing section "${section.name}" needs a width and a depth`);
      return;
    case 'reserved': {
      if (width || depth) throw new DomainError('venue.invalid_placement', `Section "${section.name}" takes its size from its rows; leave out width and depth`);
      const longestRow = Math.max(...section.rows.map((row) => row.seats));
      if (curveRadius && longestRow > 2 * Math.PI * curveRadius) {
        throw new DomainError('venue.invalid_placement', `Section "${section.name}" curves too tightly for a row of ${longestRow} seats`);
      }
      return;
    }
  }
}

function validateSection(section: SectionSpec): void {
  switch (section.kind) {
    case 'general_admission':
      if (!Number.isInteger(section.capacity) || section.capacity < 1) {
        throw new DomainError('venue.invalid_capacity', `Section "${section.name}" needs a whole-number capacity of 1 or more`);
      }
      return;
    case 'reserved': {
      if (section.rows.length === 0) {
        throw new DomainError('venue.section_without_rows', `Reserved section "${section.name}" has no rows`);
      }
      const labels = new Set<string>();
      for (const row of section.rows) {
        const label = normalizeName(row.label);
        if (labels.has(label)) {
          throw new DomainError('venue.duplicate_row', `Row "${row.label}" appears twice in "${section.name}"`);
        }
        labels.add(label);
        if (!Number.isInteger(row.seats) || row.seats < 1 || row.seats > MAX_SEATS_PER_ROW) {
          throw new DomainError(
            'venue.invalid_row_size',
            `Row "${row.label}" in "${section.name}" needs 1 to ${MAX_SEATS_PER_ROW} seats`,
          );
        }
      }
      return;
    }
  }
}
