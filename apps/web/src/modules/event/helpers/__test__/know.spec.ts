import { describe, expect, it } from 'vitest';
import { atAGlance, gatesOf } from '@/modules/event/helpers/know';

const gate = (id: string) => ({ id, name: `Gate ${id}`, note: null, coordinates: null });
const section = (name: string, gateId: string | null) => ({
  id: name,
  name,
  gateId,
  kind: 'reserved' as const,
  capacity: 10,
  ticketTypeId: 'standard',
  ticketType: 'Standard',
  priceMinor: 100,
  bookingFeeMinor: 0,
  currency: 'INR',
});

describe('what a buyer has to know', () => {
  it('is one line at the top, and none when nobody said anything', () => {
    expect(atAGlance({ minAge: 18, languages: ['hi', 'en'] })).toBe(
      'From 18 years. In Hindi and English',
    );
    expect(atAGlance({ minAge: null, languages: ['ta'] })).toBe('In Tamil');
    expect(atAGlance({ minAge: null, languages: [] })).toBeNull();
  });

  it('says whom each gate lets in, and counts them where there are many', () => {
    const venue = {
      name: 'Harbour Ground',
      city: null,
      timezone: 'Asia/Kolkata',
      address: null,
      coordinates: null,
      gates: ['1', '2', '3'].map(gate),
    };
    const sections = [
      section('Lower 101', '1'),
      section('Lower 102', '1'),
      ...['A', 'B', 'C', 'D'].map((name) => section(name, '2')),
      section('Floor', null),
    ];
    expect(gatesOf({ venue, sections }).map(({ lets }) => lets)).toEqual([
      'For Lower 101 and Lower 102',
      'For 4 sections',
      false,
    ]);
  });
});
