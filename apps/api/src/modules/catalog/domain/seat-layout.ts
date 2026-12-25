import { MAX_SEATS_PER_ROW, MAX_VENUE_CAPACITY, type Placement, type Stage } from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';

export interface RowSpec {
  label: string;
  seats: number;
}

export type SectionSpec = { name: string; placement?: Placement | undefined } & (
  { kind: 'reserved'; rows: RowSpec[] } | { kind: 'general_admission'; capacity: number }
);

export interface PlannedSeat {
  rowLabel: string;
  seatNumber: number;
}

const normalizeName = (name: string) => name.trim().toLowerCase();

/** Expands rows into individual seats, numbered from 1 within each row. */
export const planSeats = (rows: RowSpec[]): PlannedSeat[] => {
  return rows.flatMap((row) =>
    Array.from({ length: row.seats }, (_, index) => ({
      rowLabel: row.label,
      seatNumber: index + 1,
    })),
  );
};

export const sectionCapacity = (section: SectionSpec): number => {
  return section.kind === 'reserved'
    ? section.rows.reduce((sum, row) => sum + row.seats, 0)
    : section.capacity;
};

/** Checks a venue's sections, and its map if it has one, and returns its total capacity. */
export const validateVenueLayout = (
  sections: SectionSpec[],
  stage?: Stage,
): { capacity: number } => {
  if (sections.length === 0) {
    throw new DomainError('venue.no_sections', 'A venue needs at least one section');
  }

  const names = new Set<string>();
  for (const section of sections) {
    const name = normalizeName(section.name);
    if (!name) {
      throw new DomainError('venue.section_name_required', 'Every section needs a name');
    }
    if (names.has(name)) {
      throw new DomainError(
        'venue.duplicate_section',
        `Section "${section.name.trim()}" appears twice`,
      );
    }
    names.add(name);
    validateSection(section);
  }

  const capacity = sections.reduce((sum, section) => sum + sectionCapacity(section), 0);
  if (capacity > MAX_VENUE_CAPACITY) {
    throw new DomainError(
      'venue.too_large',
      `A venue can hold at most ${MAX_VENUE_CAPACITY} people`,
    );
  }
  validateMap(sections, stage);
  return { capacity };
};

/** A map is optional, but half a map would hide sections from buyers. */
export const validateMap = (sections: SectionSpec[], stage: Stage | undefined): void => {
  const placed = sections.filter((section) => section.placement).length;
  if (placed === 0 && !stage) {
    return;
  }
  if (placed < sections.length) {
    throw new DomainError('venue.map_incomplete', 'Place every section on the map, or none');
  }
  for (const section of sections) {
    validatePlacement(section);
  }
};

const validatePlacement = (section: SectionSpec): void => {
  const { width, depth, curveRadius } = section.placement ?? {};
  switch (section.kind) {
    case 'general_admission':
      if (!width || !depth) {
        throw new DomainError(
          'venue.invalid_placement',
          `Standing section "${section.name}" needs a width and a depth`,
        );
      }
      return;
    case 'reserved': {
      if (width || depth) {
        throw new DomainError(
          'venue.invalid_placement',
          `Section "${section.name}" takes its size from its rows; leave out width and depth`,
        );
      }
      const longestRow = Math.max(...section.rows.map((row) => row.seats));
      if (curveRadius && longestRow > 2 * Math.PI * curveRadius) {
        throw new DomainError(
          'venue.invalid_placement',
          `Section "${section.name}" curves too tightly for a row of ${longestRow} seats`,
        );
      }
      return;
    }
  }
};

const validateSection = (section: SectionSpec): void => {
  switch (section.kind) {
    case 'general_admission':
      if (!Number.isInteger(section.capacity) || section.capacity < 1) {
        throw new DomainError(
          'venue.invalid_capacity',
          `Section "${section.name}" needs a whole-number capacity of 1 or more`,
        );
      }
      return;
    case 'reserved': {
      if (section.rows.length === 0) {
        throw new DomainError(
          'venue.section_without_rows',
          `Reserved section "${section.name}" has no rows`,
        );
      }
      const labels = new Set<string>();
      for (const row of section.rows) {
        const label = normalizeName(row.label);
        if (labels.has(label)) {
          throw new DomainError(
            'venue.duplicate_row',
            `Row "${row.label}" appears twice in "${section.name}"`,
          );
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
};
