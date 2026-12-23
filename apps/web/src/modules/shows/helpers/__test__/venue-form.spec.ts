import { describe, expect, it } from 'vitest';
import { cityOptions, EMPTY_VENUE, gridInWords, newSection, rowName, totalPlaces, toVenueBody, venueErrors, type VenueForm, wholeNumber } from '@/modules/shows/helpers/venue-form';

const form: VenueForm = {
  name: ' Trial hall ',
  city: 'Pune',
  sections: [
    { ...newSection(0, 'Main floor'), places: '1,200' },
    { ...newSection(1, 'Stalls'), kind: 'reserved', rows: '2', seats: '12' },
  ],
};

describe('a new venue', () => {
  it('names rows A to Z, then AA', () => {
    expect([0, 25, 26, 27, 51, 52, 99].map(rowName)).toEqual(['A', 'Z', 'AA', 'AB', 'AZ', 'BA', 'CV']);
  });

  it('says what the numbers make', () => {
    expect(gridInWords({ rows: 12, seats: 12 })).toBe('Rows A to L, 12 seats each: 144 places');
    expect(gridInWords({ rows: 1, seats: 1 })).toBe('Row A, 1 seat: 1 place');
    expect(totalPlaces(form)).toBe(1_224);
  });

  it('takes whole numbers only', () => {
    expect(['12', '1,200', '0', '1.5', '-1', '', '201'].map((typed) => wholeNumber(typed, 1_500))).toEqual([12, 1200, null, null, null, null, 201]);
    expect(wholeNumber('201', 200)).toBeNull();
  });

  it('says everything that is missing', () => {
    expect(venueErrors(form)).toEqual({});
    expect(Object.keys(venueErrors(EMPTY_VENUE))).toEqual(['name', 'city', 'places:0']);
    expect(venueErrors({ ...form, sections: [...form.sections, { ...newSection(2, 'stalls'), places: '5' }] })).toEqual({ 'name:2': 'Two sections are called stalls.' });
    expect(venueErrors({ ...form, sections: [{ ...newSection(0, 'Field'), places: '200001' }] }).total).toBe('A venue can hold at most 2,00,000 people.');
    expect(Object.keys(venueErrors({ ...form, sections: [{ ...newSection(0, 'A'), kind: 'reserved', rows: '101', seats: '201' }] }))).toEqual(['rows:0', 'seats:0']);
  });

  it('is sent with its rows spelled out', () => {
    expect(toVenueBody(form)).toEqual({
      name: 'Trial hall',
      city: 'Pune',
      timezone: 'Asia/Kolkata',
      sections: [
        { name: 'Main floor', kind: 'general_admission', capacity: 1_200 },
        { name: 'Stalls', kind: 'reserved', rows: [{ label: 'A', seats: 12 }, { label: 'B', seats: 12 }] },
      ],
    });
  });

  it('offers own cities once, among the large ones', () => {
    const names = cityOptions(['Alibag', 'Mumbai', null]).map(({ value }) => value);
    expect(names.filter((name) => name === 'Mumbai')).toHaveLength(1);
    expect(names).toContain('Alibag');
  });
});
