import { MAX_CITY, MAX_SEATS_PER_ROW, MAX_VENUE_CAPACITY, type SectionKind } from '@kataar/shared';
import { formatCount, plural } from '@/common/helpers/format';
import type { Errors } from '@/modules/shows/helpers/event-form';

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
  sections: SectionForm[];
}

export const newSection = (key: number, name = ''): SectionForm => ({ key, name, kind: 'general_admission', places: '', rows: '', seats: '' });
export const EMPTY_VENUE: VenueForm = { name: '', city: '', sections: [newSection(0, 'Main floor')] };

export const nextKey = (sections: SectionForm[]) => Math.max(...sections.map(({ key }) => key)) + 1;

/** A removed section stands where it was again, among whatever was typed since. */
export function putSectionBack(form: VenueForm, section: SectionForm, place: number): VenueForm {
  const { sections } = form;
  // One that was added since may have been given its key
  const key = sections.some((other) => other.key === section.key) ? nextKey(sections) : section.key;
  return { ...form, sections: sections.toSpliced(place, 0, { ...section, key }) };
}

/** A whole number from 1 to `max`, or null. */
export function wholeNumber(typed: string, max: number): number | null {
  const text = typed.replaceAll(/[,\s]/g, '');
  const value = /^\d{1,9}$/.test(text) ? Number(text) : 0;
  return value >= 1 && value <= max ? value : null;
}

/** A to Z, then AA, AB, as theatres count. */
export function rowName(index: number): string {
  const letter = String.fromCodePoint(65 + (index % 26));
  return index < 26 ? letter : rowName(Math.floor(index / 26) - 1) + letter;
}

/** "12", or "10, 11, 12"; null when one of them cannot be the length of a row. */
function numbersIn(seats: string): number[] | null {
  const numbers = seats.trim().split(/[,\s]+/).map((typed) => wholeNumber(typed, MAX_SEATS_PER_ROW));
  return numbers.every((number) => number !== null) ? numbers : null;
}

/** The seats in each row of a numbered section, front row first, or null while its fields are not both right. */
export function rowSizes({ rows, seats }: SectionForm): number[] | null {
  const [count, sizes] = [wholeNumber(rows, MAX_ROWS), numbersIn(seats)];
  if (!count || !sizes) return null;
  if (sizes.length === 1) return Array.from({ length: count }, () => sizes[0]!);
  return sizes.length === count ? sizes : null;
}

const seatsIn = (sizes: number[]) => sizes.reduce((total, size) => total + size, 0);

/** "Rows A to L, 12 seats each: 144 places", or "Rows A to C, 10 to 12 seats: 33 places" */
export function rowsInWords(sizes: number[]): string {
  const named = sizes.length === 1 ? 'Row A' : `Rows A to ${rowName(sizes.length - 1)}`;
  const [fewest, most] = [Math.min(...sizes), Math.max(...sizes)];
  const each = fewest === most ? plural(most, 'seat') + (sizes.length === 1 ? '' : ' each') : `${fewest} to ${most} seats`;
  return `${named}, ${each}: ${plural(seatsIn(sizes), 'place')}`;
}

export function sectionPlaces(section: SectionForm): number {
  switch (section.kind) {
    case 'general_admission':
      return wholeNumber(section.places, Number.MAX_SAFE_INTEGER) ?? 0;
    case 'reserved':
      return seatsIn(rowSizes(section) ?? []);
  }
}

export const totalPlaces = ({ sections }: VenueForm) => sections.reduce((sum, section) => sum + sectionPlaces(section), 0);

export function venueErrors(form: VenueForm): Errors {
  const errors: Errors = {};
  if (!form.name.trim()) errors.name = 'Give the venue a name.';
  if (!form.city.trim() || form.city.trim().length > MAX_CITY) errors.city = 'Choose the city, so buyers nearby can find it.';
  const names = new Set<string>();
  for (const section of form.sections) {
    const name = section.name.trim();
    if (!name) errors[`name:${section.key}`] = 'Name this section.';
    else if (names.has(name.toLowerCase())) errors[`name:${section.key}`] = `Two sections are called ${name}.`;
    names.add(name.toLowerCase());
    switch (section.kind) {
      case 'general_admission':
        if (!sectionPlaces(section)) errors[`places:${section.key}`] = 'How many people fit? Use a whole number, 1 or more.';
        break;
      case 'reserved':
        if (!wholeNumber(section.rows, MAX_ROWS)) errors[`rows:${section.key}`] = `Use 1 to ${MAX_ROWS} rows.`;
        if (!numbersIn(section.seats)) errors[`seats:${section.key}`] = `Use 1 to ${MAX_SEATS_PER_ROW} seats in a row.`;
        else if (!errors[`rows:${section.key}`] && !rowSizes(section)) errors[`seats:${section.key}`] = `Give one number for all rows, or one for each of the ${section.rows.trim()}.`;
        break;
    }
  }
  if (totalPlaces(form) > MAX_VENUE_CAPACITY) errors.total = `A venue can hold at most ${formatCount(MAX_VENUE_CAPACITY)} people.`;
  return errors;
}

export interface VenueBody {
  name: string;
  city: string;
  timezone: string;
  sections: ({ name: string; kind: 'general_admission'; capacity: number } | { name: string; kind: 'reserved'; rows: { label: string; seats: number }[] })[];
}

/** What the API is sent. Only for a form without errors. */
export function toVenueBody(form: VenueForm): VenueBody {
  return {
    name: form.name.trim(),
    city: form.city.trim(),
    timezone: 'Asia/Kolkata',
    sections: form.sections.map((section) => {
      const name = section.name.trim();
      switch (section.kind) {
        case 'general_admission':
          return { name, kind: section.kind, capacity: sectionPlaces(section) };
        case 'reserved':
          return { name, kind: section.kind, rows: rowSizes(section)!.map((seats, i) => ({ label: rowName(i), seats })) };
      }
    }),
  };
}

const CITIES = [
  'Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Ahmedabad', 'Chennai', 'Kolkata', 'Pune', 'Jaipur', 'Surat', 'Lucknow',
  'Kanpur', 'Nagpur', 'Indore', 'Bhopal', 'Visakhapatnam', 'Patna', 'Vadodara', 'Ludhiana', 'Agra', 'Nashik', 'Varanasi',
  'Amritsar', 'Ranchi', 'Coimbatore', 'Kochi', 'Chandigarh', 'Guwahati', 'Mysuru', 'Thiruvananthapuram', 'Goa', 'Gurugram', 'Noida',
];

/** The largest cities and the organizer's own, by name. */
export const cityOptions = (own: (string | null)[]) => [...new Set([...CITIES, ...own.filter((city) => city !== null)])].toSorted((a, b) => a.localeCompare(b)).map((city) => ({ value: city, label: city }));
