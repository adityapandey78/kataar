import { describe, expect, it } from 'vitest';
import { mapsLink } from '@/common/helpers/maps-link';

const to = (place: Parameters<typeof mapsLink>[0]) => new URL(mapsLink(place));

describe('the way in Google Maps', () => {
  it('leads to the point, when somebody gave one', () => {
    const link = to({
      name: 'Harbour Ground',
      address: 'MG Road',
      city: 'Mumbai',
      coordinates: { latitude: 12.97883, longitude: 77.59962 },
    });
    expect(link.origin + link.pathname).toBe('https://www.google.com/maps/dir/');
    expect(Object.fromEntries(link.searchParams)).toEqual({
      api: '1',
      destination: '12.97883,77.59962',
    });
  });

  it('searches for the name and the address without one', () => {
    expect(
      to({
        name: 'Rang & Co',
        address: '12 Fort Road',
        city: 'Mumbai',
        coordinates: null,
      }).searchParams.get('destination'),
    ).toBe('Rang & Co, 12 Fort Road, Mumbai');
    expect(
      to({ name: 'Rang Bhavan', address: null, city: null, coordinates: null }).searchParams.get(
        'destination',
      ),
    ).toBe('Rang Bhavan');
  });
});
