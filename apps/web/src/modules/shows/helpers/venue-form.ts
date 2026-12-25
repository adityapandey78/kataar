import {
  CITIES,
  cityNamed,
  MAX_CITY,
  MAX_SEATS_PER_ROW,
  MAX_VENUE_CAPACITY,
  SECTION_KIND,
  type SectionKind,
} from '@kataar/shared';
import { formatCount, plural } from '@/common/helpers/format';
import type { Option } from '@/common/helpers/listbox';
import type { Errors } from '@/modules/shows/helpers/event-form';
import { wholeNumber } from '@/modules/shows/helpers/whole-number';

/** Of the form. The API takes more. */
export const MAX_FORM_SECTIONS = 20;
const MAX_ROWS = 100;

export interface SectionForm {
  key: number;
  name: string;
  kind: SectionKind;
  /** Numbers stay as typed until they are sent, so that a half-typed one is not corrected under someone's fingers. */
  places: string;
  rows: string;
  /** One number for every row, or one for each. */
  seats: string;
}

export interface VenueForm {
  name: string;
  city: string;
  address: string;
  sections: SectionForm[];
}

export const newSection = (key: number, name = ''): SectionForm => ({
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
  sections: [newSection(0, 'Main floor')],
};

export const nextKey = (sections: SectionForm[]) => Math.max(...sections.map(({ key }) => key)) + 1;

/** A removed section stands where it was again, among whatever was typed since. */
export const putSectionBack = (form: VenueForm, section: SectionForm, place: number): VenueForm => {
  const { sections } = form;
  // One that was added since may have been given its key
  const key = sections.some((other) => other.key === section.key) ? nextKey(sections) : section.key;
  return { ...form, sections: sections.toSpliced(place, 0, { ...section, key }) };
};

/** A to Z, then AA, AB, as theatres count. */
export const rowName = (index: number): string => {
  const letter = String.fromCodePoint(65 + (index % 26));
  return index < 26 ? letter : rowName(Math.floor(index / 26) - 1) + letter;
};

/** "12", or "10, 11, 12"; null when one of them cannot be the length of a row. */
const numbersIn = (seats: string): number[] | null => {
  const numbers = seats
    .trim()
    .split(/[,\s]+/)
    .map((typed) => wholeNumber(typed, MAX_SEATS_PER_ROW));
  return numbers.every((number) => number !== null) ? numbers : null;
};

/** The seats in each row of a numbered section, front row first, or null while its fields are not both right. */
export const rowSizes = ({ rows, seats }: SectionForm): number[] | null => {
  const [count, sizes] = [wholeNumber(rows, MAX_ROWS), numbersIn(seats)];
  if (!count || !sizes) {
    return null;
  }
  if (sizes.length === 1) {
    return Array.from({ length: count }, () => sizes[0]!);
  }
  return sizes.length === count ? sizes : null;
};

const seatsIn = (sizes: number[]) => sizes.reduce((total, size) => total + size, 0);

/** "Rows A to L, 12 seats each: 144 places", or "Rows A to C, 10 to 12 seats: 33 places" */
export const rowsInWords = (sizes: number[]): string => {
  const named = sizes.length === 1 ? 'Row A' : `Rows A to ${rowName(sizes.length - 1)}`;
  const [fewest, most] = [Math.min(...sizes), Math.max(...sizes)];
  const each =
    fewest === most
      ? plural(most, 'seat') + (sizes.length === 1 ? '' : ' each')
      : `${fewest} to ${most} seats`;
  return `${named}, ${each}: ${plural(seatsIn(sizes), 'place')}`;
};

export const sectionPlaces = (section: SectionForm): number => {
  switch (section.kind) {
    case SECTION_KIND.GENERAL_ADMISSION:
      return wholeNumber(section.places, Number.MAX_SAFE_INTEGER) ?? 0;
    case SECTION_KIND.RESERVED:
      return seatsIn(rowSizes(section) ?? []);
  }
};

export const totalPlaces = ({ sections }: VenueForm) =>
  sections.reduce((sum, section) => sum + sectionPlaces(section), 0);

export const venueErrors = (form: VenueForm): Errors => {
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
    switch (section.kind) {
      case SECTION_KIND.GENERAL_ADMISSION:
        if (!sectionPlaces(section)) {
          errors[`places:${section.key}`] = 'How many people fit? Use a whole number, 1 or more.';
        }
        break;
      case SECTION_KIND.RESERVED:
        if (!wholeNumber(section.rows, MAX_ROWS)) {
          errors[`rows:${section.key}`] = `Use 1 to ${MAX_ROWS} rows.`;
        }
        if (!numbersIn(section.seats)) {
          errors[`seats:${section.key}`] = `Use 1 to ${MAX_SEATS_PER_ROW} seats in a row.`;
        } else if (!errors[`rows:${section.key}`] && !rowSizes(section)) {
          errors[`seats:${section.key}`] =
            `Give one number for all rows, or one for each of the ${section.rows.trim()}.`;
        }
        break;
    }
  }
  if (totalPlaces(form) > MAX_VENUE_CAPACITY) {
    errors.total = `A venue can hold at most ${formatCount(MAX_VENUE_CAPACITY)} people.`;
  }
  return errors;
};

export interface VenueBody {
  name: string;
  city: string;
  address?: string;
  timezone: string;
  sections: (
    | { name: string; kind: typeof SECTION_KIND.GENERAL_ADMISSION; capacity: number }
    | { name: string; kind: typeof SECTION_KIND.RESERVED; rows: { label: string; seats: number }[] }
  )[];
}

/** What the API is sent. Only for a form without errors. */
export const toVenueBody = (form: VenueForm): VenueBody => {
  const address = form.address.trim();
  return {
    name: form.name.trim(),
    city: form.city.trim(),
    ...(address && { address }),
    timezone: 'Asia/Kolkata',
    sections: form.sections.map((section) => {
      const name = section.name.trim();
      switch (section.kind) {
        case SECTION_KIND.GENERAL_ADMISSION:
          return { name, kind: section.kind, capacity: sectionPlaces(section) };
        case SECTION_KIND.RESERVED:
          return {
            name,
            kind: section.kind,
            rows: rowSizes(section)!.map((seats, i) => ({ label: rowName(i), seats })),
          };
      }
    }),
  };
};

/** Every place we know, found by its other names too. */
const PLACES = CITIES.flatMap(({ name, places, names }) =>
  places.map((place) => ({
    value: place,
    label: place,
    note:
      place === name
        ? names.filter((other) => !places.includes(other)).join(', ') || undefined
        : name,
  })),
);

/** Those and the organizer's own, by name. */
export const cityOptions = (own: (string | null)[]): Option[] =>
  [
    ...PLACES,
    ...[...new Set(own)]
      .filter((city) => city !== null && !cityNamed(city))
      .map((city) => ({ value: city!, label: city! })),
  ].toSorted((a, b) => a.label.localeCompare(b.label));
