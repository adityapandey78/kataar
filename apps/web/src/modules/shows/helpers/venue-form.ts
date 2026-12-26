import {
  CITIES,
  cityNamed,
  MAX_CITY,
  MAX_SEATS_PER_ROW,
  MAX_VENUE_CAPACITY,
  SECTION_KIND,
} from '@kataar/shared';
import { INDIA_TIME_ZONE } from '@/common/constants/time';
import { formatCount, plural } from '@/common/helpers/format';
import type { Option } from '@/common/types/helpers';
import { parseWholeNumber } from '@/modules/shows/helpers/whole-number';
import type { Errors, SectionForm, VenueBody, VenueForm } from '@/modules/shows/types/helpers';

/** The API takes more. */
export const MAX_FORM_SECTIONS = 20;
const MAX_ROWS = 100;

export const createSection = (key: number, name = ''): SectionForm => ({
  key,
  name,
  kind: SECTION_KIND.GENERAL_ADMISSION,
  places: '',
  rows: '',
  seats: '',
});
export const EMPTY_VENUE: VenueForm = {
  name: '',
  city: '',
  address: '',
  sections: [createSection(0, 'Main floor')],
};

export const nextSectionKey = (sections: SectionForm[]) =>
  Math.max(...sections.map(({ key }) => key)) + 1;

export const restoreSection = (form: VenueForm, section: SectionForm, index: number): VenueForm => {
  const { sections } = form;
  // One that was added since may have been given its key
  const isKeyTaken = sections.some((other) => other.key === section.key);
  const key = isKeyTaken ? nextSectionKey(sections) : section.key;
  return { ...form, sections: sections.toSpliced(index, 0, { ...section, key }) };
};

/** A to Z, then AA, AB, as theatres count. */
export const rowName = (index: number): string => {
  const letter = String.fromCodePoint(65 + (index % 26));
  return index < 26 ? letter : rowName(Math.floor(index / 26) - 1) + letter;
};

/** "12", or "10, 11, 12"; null when one of them cannot be the length of a row. */
const parseSeatCounts = (seats: string): number[] | null => {
  const numbers = seats
    .trim()
    .split(/[,\s]+/)
    .map((typed) => parseWholeNumber(typed, MAX_SEATS_PER_ROW));
  return numbers.every((number) => number !== null) ? numbers : null;
};

/** The seats in each row of a numbered section, front row first, or null while its fields are not both right. */
export const parseRowSizes = ({ rows, seats }: SectionForm): number[] | null => {
  const rowCount = parseWholeNumber(rows, MAX_ROWS);
  const sizes = parseSeatCounts(seats);
  if (!rowCount || !sizes) {
    return null;
  }
  if (sizes.length === 1) {
    return Array.from({ length: rowCount }, () => sizes[0]!);
  }
  return sizes.length === rowCount ? sizes : null;
};

const countSeats = (sizes: number[]) => sizes.reduce((total, size) => total + size, 0);

/** "Rows A to L, 12 seats each: 144 places", or "Rows A to C, 10 to 12 seats: 33 places" */
export const rowsText = (sizes: number[]): string => {
  const places = plural(countSeats(sizes), 'place');
  const [fewest, most] = [Math.min(...sizes), Math.max(...sizes)];
  if (sizes.length === 1) {
    return `Row A, ${plural(most, 'seat')}: ${places}`;
  }
  const seats = fewest === most ? `${plural(most, 'seat')} each` : `${fewest} to ${most} seats`;
  return `Rows A to ${rowName(sizes.length - 1)}, ${seats}: ${places}`;
};

const countSectionPlaces = (section: SectionForm): number => {
  switch (section.kind) {
    case SECTION_KIND.GENERAL_ADMISSION:
      return parseWholeNumber(section.places, Number.MAX_SAFE_INTEGER) ?? 0;
    case SECTION_KIND.RESERVED:
      return countSeats(parseRowSizes(section) ?? []);
  }
};

export const countVenuePlaces = ({ sections }: VenueForm) =>
  sections.reduce((sum, section) => sum + countSectionPlaces(section), 0);

export const validateVenue = (form: VenueForm): Errors => {
  const errors: Errors = {};
  if (!form.name.trim()) {
    errors.name = 'Give the venue a name.';
  }
  if (!form.city.trim() || form.city.trim().length > MAX_CITY) {
    errors.city = 'Choose the city, so buyers nearby can find it.';
  }
  const names = new Set<string>();
  for (const section of form.sections) {
    const name = section.name.trim();
    if (!name) {
      errors[`name:${section.key}`] = 'Name this section.';
    } else if (names.has(name.toLowerCase())) {
      errors[`name:${section.key}`] = `Two sections are called ${name}.`;
    }
    names.add(name.toLowerCase());
    Object.assign(errors, validateSectionSize(section));
  }
  if (countVenuePlaces(form) > MAX_VENUE_CAPACITY) {
    errors.total = `A venue can hold at most ${formatCount(MAX_VENUE_CAPACITY)} people.`;
  }
  return errors;
};

const validateSectionSize = (section: SectionForm): Errors => {
  switch (section.kind) {
    case SECTION_KIND.GENERAL_ADMISSION:
      return countSectionPlaces(section) > 0
        ? {}
        : { [`places:${section.key}`]: 'How many people fit? Use a whole number, 1 or more.' };
    case SECTION_KIND.RESERVED:
      return validateRows(section);
  }
};

const validateRows = (section: SectionForm): Errors => {
  const errors: Errors = {};
  const hasRowCount = parseWholeNumber(section.rows, MAX_ROWS) !== null;
  if (!hasRowCount) {
    errors[`rows:${section.key}`] = `Use 1 to ${MAX_ROWS} rows.`;
  }
  if (!parseSeatCounts(section.seats)) {
    errors[`seats:${section.key}`] = `Use 1 to ${MAX_SEATS_PER_ROW} seats in a row.`;
  } else if (hasRowCount && !parseRowSizes(section)) {
    errors[`seats:${section.key}`] =
      `Give one number for all rows, or one for each of the ${section.rows.trim()}.`;
  }
  return errors;
};

/** Only for a form without errors. */
export const toVenueBody = (form: VenueForm): VenueBody => {
  const address = form.address.trim();
  return {
    name: form.name.trim(),
    city: form.city.trim(),
    ...(address && { address }),
    timezone: INDIA_TIME_ZONE,
    sections: form.sections.map(toSectionBody),
  };
};

const toSectionBody = (section: SectionForm): VenueBody['sections'][number] => {
  const name = section.name.trim();
  switch (section.kind) {
    case SECTION_KIND.GENERAL_ADMISSION:
      return { name, kind: section.kind, capacity: countSectionPlaces(section) };
    case SECTION_KIND.RESERVED:
      return {
        name,
        kind: section.kind,
        rows: parseRowSizes(section)!.map((seats, index) => ({ label: rowName(index), seats })),
      };
  }
};

const KNOWN_CITY_OPTIONS = CITIES.flatMap(({ name, places, names }) =>
  places.map((place) => ({
    value: place,
    label: place,
    note:
      place === name
        ? names.filter((other) => !places.includes(other)).join(', ') || undefined
        : name,
  })),
);

export const createCityOptions = (venueCities: (string | null)[]): Option[] =>
  [
    ...KNOWN_CITY_OPTIONS,
    ...[...new Set(venueCities)]
      .filter((city) => city !== null && !cityNamed(city))
      .map((city) => ({ value: city!, label: city! })),
  ].toSorted((a, b) => a.label.localeCompare(b.label));
