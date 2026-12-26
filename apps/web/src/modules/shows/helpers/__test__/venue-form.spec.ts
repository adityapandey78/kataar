import { describe, expect, it } from 'vitest';
import { findMatches } from '@/common/helpers/option-search';
import {
  createCityOptions,
  EMPTY_VENUE,
  createSection,
  nextSectionKey,
  restoreSection,
  rowName,
  rowsText,
  countVenuePlaces,
  toVenueBody,
  validateVenue,
} from '@/modules/shows/helpers/venue-form';
import { parseWholeNumber } from '@/modules/shows/helpers/whole-number';
import type { SectionForm, VenueForm } from '@/modules/shows/types/helpers';

const form: VenueForm = {
  name: ' Trial hall ',
  city: 'Pune',
  address: ' 12 Fort Road ',
  sections: [
    { ...createSection(0, 'Main floor'), places: '1,200' },
    { ...createSection(1, 'Stalls'), kind: 'reserved', rows: '2', seats: '12' },
  ],
};

const fan = (seats: string): VenueForm => ({
  ...form,
  sections: [{ ...createSection(0, 'Circle'), kind: 'reserved', rows: '3', seats }],
});

describe('a new venue', () => {
  it('names rows A to Z, then AA', () => {
    expect([0, 25, 26, 27, 51, 52, 99].map(rowName)).toEqual([
      'A',
      'Z',
      'AA',
      'AB',
      'AZ',
      'BA',
      'CV',
    ]);
  });

  it('says what the numbers make', () => {
    expect(rowsText(Array.from({ length: 12 }, () => 12))).toBe(
      'Rows A to L, 12 seats each: 144 places',
    );
    expect(rowsText([1])).toBe('Row A, 1 seat: 1 place');
    expect(rowsText([10, 11, 12])).toBe('Rows A to C, 10 to 12 seats: 33 places');
    expect(countVenuePlaces(form)).toBe(1_224);
  });

  it('takes whole numbers only', () => {
    expect(
      ['12', '1,200', '0', '1.5', '-1', '', '201'].map((typed) => parseWholeNumber(typed, 1_500)),
    ).toEqual([12, 1200, null, null, null, null, 201]);
    expect(parseWholeNumber('201', 200)).toBeNull();
  });

  it('says everything that is missing', () => {
    expect(validateVenue(form)).toEqual({});
    expect(Object.keys(validateVenue(EMPTY_VENUE))).toEqual(['name', 'city', 'places:0']);
    expect(
      validateVenue({
        ...form,
        sections: [...form.sections, { ...createSection(2, 'stalls'), places: '5' }],
      }),
    ).toEqual({ 'name:2': 'Two sections are called stalls.' });
    expect(
      validateVenue({ ...form, sections: [{ ...createSection(0, 'Field'), places: '200001' }] })
        .total,
    ).toBe('A venue can hold at most 2,00,000 people.');
    expect(
      Object.keys(
        validateVenue({
          ...form,
          sections: [{ ...createSection(0, 'A'), kind: 'reserved', rows: '101', seats: '201' }],
        }),
      ),
    ).toEqual(['rows:0', 'seats:0']);
  });

  it('is sent with its rows spelled out', () => {
    expect(toVenueBody(form)).toEqual({
      name: 'Trial hall',
      city: 'Pune',
      address: '12 Fort Road',
      timezone: 'Asia/Kolkata',
      sections: [
        { name: 'Main floor', kind: 'general_admission', capacity: 1_200 },
        {
          name: 'Stalls',
          kind: 'reserved',
          rows: [
            { label: 'A', seats: 12 },
            { label: 'B', seats: 12 },
          ],
        },
      ],
    });
  });

  it('takes rows of different lengths, one number for each', () => {
    expect(toVenueBody(fan(' 10, 11 12')).sections).toEqual([
      {
        name: 'Circle',
        kind: 'reserved',
        rows: [
          { label: 'A', seats: 10 },
          { label: 'B', seats: 11 },
          { label: 'C', seats: 12 },
        ],
      },
    ]);
    expect(validateVenue(fan('10, 11'))).toEqual({
      'seats:0': 'Give one number for all rows, or one for each of the 3.',
    });
    expect(validateVenue(fan('10, 11, 201'))).toEqual({
      'seats:0': 'Use 1 to 200 seats in a row.',
    });
    expect(validateVenue(fan('10,,'))).toHaveProperty('seats:0');
  });

  it('offers own cities once, among all that we know', () => {
    const names = createCityOptions(['Mohenjo', 'Mohenjo', 'Mumbai', 'bangalore', null]).map(
      ({ value }) => value,
    );
    for (const name of ['Mohenjo', 'Mumbai', 'Bengaluru']) {
      expect(names.filter((one) => one === name)).toHaveLength(1);
    }
    expect(names).not.toContain('bangalore');
  });

  it('finds a city by another name, and a suburb with its city', () => {
    const found = (typed: string) =>
      findMatches(createCityOptions([]), typed).map(({ label, note }) => `${label}: ${note}`);
    expect(found('bangalore')).toEqual(['Bengaluru: Bangalore, Blr']);
    expect(found('thane')).toEqual(['Thane: Mumbai']);
  });
});

describe('a removed section that comes back', () => {
  const [floor, stalls] = form.sections as [SectionForm, SectionForm];

  it('stands where it was, and leaves what was typed since', () => {
    const since = { ...form, name: 'New name', sections: [{ ...stalls, seats: '14' }] };
    expect(restoreSection(since, floor, 0)).toEqual({
      ...form,
      name: 'New name',
      sections: [floor, { ...stalls, seats: '14' }],
    });
  });

  it('does not share its key with a section added since', () => {
    const added = { ...createSection(nextSectionKey([floor]), 'Balcony'), places: '80' };
    expect(added.key).toBe(stalls.key);
    expect(restoreSection({ ...form, sections: [floor, added] }, stalls, 1).sections).toEqual([
      floor,
      { ...stalls, key: 2 },
      added,
    ]);
  });
});
