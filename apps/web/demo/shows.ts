import { stadium, type Venue } from '../e2e/venues.ts';

export interface DemoShow {
  name: string;
  venueName: string;
  startsAt: string;
  venue: Venue;
  /** How many groups have already bought eight seats together. */
  groupsSold: number;
}

const rowsOf = (count: number, seats: number, grow = 0) => Array.from({ length: count }, (_, i) => ({ label: String.fromCharCode(65 + i), seats: seats + i * grow }));

/** Three blocks of stalls and a circle, bent around the stage. */
const playhouse: Venue = {
  stage: { label: 'Stage', shape: 'rectangle', x: 0, y: -4, width: 26, depth: 5 },
  sections: [
    ...[24, 0, -24].map((rotation, i) => ({
      name: ['Stalls left', 'Stalls centre', 'Stalls right'][i]!,
      kind: 'reserved',
      priceMinor: 180_000,
      rows: rowsOf(12, 12, 1),
      placement: around(32, rotation),
    })),
    ...[13, -13].map((rotation, i) => ({
      name: ['Circle left', 'Circle right'][i]!,
      kind: 'reserved',
      priceMinor: 90_000,
      rows: rowsOf(7, 23, 1),
      placement: around(50, rotation),
    })),
  ],
};

/** A place on a circle whose front is at the stage. */
function around(radius: number, rotation: number) {
  const angle = (rotation * Math.PI) / 180;
  return { x: -Math.sin(angle) * radius, y: Math.cos(angle) * radius - 28, rotation, curveRadius: radius };
}

const club: Venue = {
  sections: [
    { name: 'Floor', kind: 'general_admission', priceMinor: 149_900, capacity: 600 },
    { name: 'Balcony', kind: 'general_admission', priceMinor: 249_900, capacity: 120 },
  ],
};

const backRoom: Venue = {
  stage: { label: 'Mic', shape: 'ellipse', x: 0, y: -4, width: 4, depth: 3 },
  sections: [{ name: 'Chairs', kind: 'reserved', priceMinor: 0, rows: rowsOf(6, 10), placement: { x: 0, y: 0, rotation: 0, curveRadius: 18 } }],
};

export const SHOWS: DemoShow[] = [
  { name: 'Midnight Qawwali', venueName: 'Rang Bhavan', startsAt: '2027-01-16T15:30:00.000Z', venue: playhouse, groupsSold: 24 },
  { name: 'Mumbai v Chennai', venueName: 'Harbour Ground', startsAt: '2027-02-06T14:00:00.000Z', venue: stadium(), groupsSold: 60 },
  { name: 'Open Mic Sunday', venueName: 'The Back Room', startsAt: '2027-01-24T13:30:00.000Z', venue: backRoom, groupsSold: 2 },
  { name: 'Basement Techno', venueName: 'Unit 9', startsAt: '2027-01-30T17:30:00.000Z', venue: club, groupsSold: 0 },
  { name: 'Kathak by Candlelight', venueName: 'Rang Bhavan', startsAt: '2027-02-13T13:30:00.000Z', venue: playhouse, groupsSold: 12 },
  { name: 'Garba on the Pier', venueName: 'Pier Four', startsAt: '2027-02-20T13:00:00.000Z', venue: club, groupsSold: 0 },
];
