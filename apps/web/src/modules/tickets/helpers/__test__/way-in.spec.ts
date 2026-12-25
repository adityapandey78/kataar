import { describe, expect, it } from 'vitest';
import { wayIn } from '@/modules/tickets/helpers/way-in';

const VENUE = { latitude: 19.07, longitude: 72.87 };
const GATE = { latitude: 19.08, longitude: 72.88 };
const event = {
  id: 'e',
  name: 'Monsoon',
  startsAt: '',
  endsAt: null,
  endIsGuess: false,
  doorsAt: null,
  category: 'music' as const,
  type: null,
  isPass: false,
  cancelled: false,
  bring: [],
  openingHours: null,
  venue: 'Rang Bhavan',
  address: 'Fort Road',
  city: 'Mumbai',
  coordinates: VENUE,
  timezone: 'Asia/Kolkata',
};

describe('the way in on a ticket', () => {
  it('leads to the gate of the ticket', () => {
    expect(wayIn({ event, gate: { name: 'Gate 4', note: null, coordinates: GATE } })).toEqual({
      of: 'Gate 4',
      place: { name: 'Rang Bhavan', address: 'Fort Road', city: 'Mumbai', coordinates: GATE },
    });
  });

  it.each([null, { name: 'Gate 1', note: null, coordinates: null }])(
    'leads to the venue when the gate is %j',
    (gate) => {
      expect(wayIn({ event, gate })).toMatchObject({
        of: 'Rang Bhavan',
        place: { coordinates: VENUE },
      });
    },
  );
});
