import { sumBy } from 'es-toolkit';
import {
  MAX_SEATS_PER_ROW,
  MAX_VENUE_CAPACITY,
  type Placement,
  SECTION_KIND,
  type Stage,
  VENUE_ERROR,
  type VenueDetails,
} from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';
import type { PlannedSeat, RowSpec, SectionSpec } from '@/modules/catalog/types/domain.js';

const normalizeName = (name: string) => name.trim().toLowerCase();

/** Expands rows into individual seats, numbered from 1 within each row. */
export const planSeats = (rows: RowSpec[]): PlannedSeat[] =>
  rows.flatMap((row) =>
    Array.from({ length: row.seats }, (_, index) => ({
      rowLabel: row.label,
      seatNumber: index + 1,
    })),
  );

export const sectionCapacity = (section: SectionSpec): number =>
  section.kind === SECTION_KIND.RESERVED
    ? sumBy(section.rows, ({ seats }) => seats)
    : section.capacity;

/** Checks a venue's sections, and its map if it has one, and returns its total capacity. */
export const validateVenueLayout = (
  sections: SectionSpec[],
  stage?: Stage,
): { capacity: number } => {
  if (sections.length === 0) {
    throw new DomainError(VENUE_ERROR.NO_SECTIONS, 'A venue needs at least one section');
  }

  const names = new Set<string>();
  for (const section of sections) {
    const name = normalizeName(section.name);
    if (!name) {
      throw new DomainError(VENUE_ERROR.SECTION_NAME_REQUIRED, 'Every section needs a name');
    }
    if (names.has(name)) {
      throw new DomainError(
        VENUE_ERROR.DUPLICATE_SECTION,
        `Section "${section.name.trim()}" appears twice`,
      );
    }
    names.add(name);
    validateSection(section);
  }

  const capacity = sumBy(sections, sectionCapacity);
  if (capacity > MAX_VENUE_CAPACITY) {
    throw new DomainError(
      VENUE_ERROR.TOO_LARGE,
      `A venue can hold at most ${MAX_VENUE_CAPACITY} people`,
    );
  }
  validateMap(sections, stage);
  return { capacity };
};

/** Puts the sections of a venue where `placedSections` says: all of them, or none for no map. */
export const placeSections = (
  sections: VenueDetails['sections'],
  placedSections: { id: string; placement: Placement }[],
  stage: Stage | null,
): VenueDetails['sections'] => {
  const placements = new Map(placedSections.map(({ id, placement }) => [id, placement]));
  const venueSectionIds = new Set(sections.map(({ id }) => id));
  const isOneTwice = placements.size < placedSections.length;
  const isOneUnknown = placedSections.some(({ id }) => !venueSectionIds.has(id));
  if (isOneTwice || isOneUnknown) {
    throw new DomainError(
      VENUE_ERROR.UNKNOWN_SECTION,
      'Name each section of this venue once, and no others',
    );
  }
  validateMap(
    sections.map((section) => ({ ...section, placement: placements.get(section.id) })),
    stage,
  );
  return sections.map((section) => ({
    ...section,
    placement: placements.get(section.id) ?? null,
  }));
};

/** A map is optional, but half a map would hide sections from buyers. */
const validateMap = (sections: SectionSpec[], stage: Stage | null | undefined): void => {
  const placedSections = sections.filter((section) => section.placement);
  const hasNoMap = placedSections.length === 0 && !stage;
  if (hasNoMap) {
    return;
  }
  if (placedSections.length < sections.length) {
    throw new DomainError(VENUE_ERROR.MAP_INCOMPLETE, 'Place every section on the map, or none');
  }
  for (const section of sections) {
    validatePlacement(section);
  }
};

const validatePlacement = (section: SectionSpec): void => {
  const { width, depth, curveRadius } = section.placement ?? {};
  switch (section.kind) {
    case SECTION_KIND.GENERAL_ADMISSION:
      if (!width || !depth) {
        throw new DomainError(
          VENUE_ERROR.INVALID_PLACEMENT,
          `Standing section "${section.name}" needs a width and a depth`,
        );
      }
      return;
    case SECTION_KIND.RESERVED: {
      if (width || depth) {
        throw new DomainError(
          VENUE_ERROR.INVALID_PLACEMENT,
          `Section "${section.name}" takes its size from its rows; leave out width and depth`,
        );
      }
      const longestRow = Math.max(...section.rows.map((row) => row.seats));
      if (curveRadius && longestRow > 2 * Math.PI * curveRadius) {
        throw new DomainError(
          VENUE_ERROR.INVALID_PLACEMENT,
          `Section "${section.name}" curves too tightly for a row of ${longestRow} seats`,
        );
      }
      return;
    }
  }
};

const validateSection = (section: SectionSpec): void => {
  switch (section.kind) {
    case SECTION_KIND.GENERAL_ADMISSION:
      if (!Number.isInteger(section.capacity) || section.capacity < 1) {
        throw new DomainError(
          VENUE_ERROR.INVALID_CAPACITY,
          `Section "${section.name}" needs a whole-number capacity of 1 or more`,
        );
      }
      return;
    case SECTION_KIND.RESERVED:
      validateRows(section.name, section.rows);
      return;
  }
};

const validateRows = (sectionName: string, rows: RowSpec[]): void => {
  if (rows.length === 0) {
    throw new DomainError(
      VENUE_ERROR.SECTION_WITHOUT_ROWS,
      `Reserved section "${sectionName}" has no rows`,
    );
  }
  const labels = new Set<string>();
  for (const row of rows) {
    const label = normalizeName(row.label);
    if (labels.has(label)) {
      throw new DomainError(
        VENUE_ERROR.DUPLICATE_ROW,
        `Row "${row.label}" appears twice in "${sectionName}"`,
      );
    }
    labels.add(label);
    if (!Number.isInteger(row.seats) || row.seats < 1 || row.seats > MAX_SEATS_PER_ROW) {
      throw new DomainError(
        VENUE_ERROR.INVALID_ROW_SIZE,
        `Row "${row.label}" in "${sectionName}" needs 1 to ${MAX_SEATS_PER_ROW} seats`,
      );
    }
  }
};
