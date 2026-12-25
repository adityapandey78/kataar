import type { EventType } from '@kataar/shared';
import { stadium, type Venue } from '../e2e/venues.ts';

export interface DemoShow {
  name: string;
  venueName: string;
  city: string;
  type?: EventType;
  /** What its organizer calls it, instead of a type. */
  suggestedType?: string;
  description: string;
  /** All of them made up. */
  people?: {
    performers: { name: string; role?: string }[];
    sponsors: { name: string; role?: string; link?: string }[];
  };
  startsAt: string;
  /** Its other dates, each with places of its own. */
  moreDates?: string[];
  /** From the start to the end, on every day it runs: three unless it says. */
  hours?: number;
  /** On one ticket. One unless it says. */
  days?: number;
  /** How long before the start people may come in. */
  doorsHours?: number;
  venue: Venue;
  /** How many groups have already bought eight seats together. */
  groupsSold: number;
  /** Tickets sold at the box office where nobody has a seat of their own. */
  boxOffice?: number;
  /** The most that one buyer may have. */
  perPerson?: number;
  /** Tickets sold in the store, in orders of this many. */
  orders?: { tickets: number; each: number };
  /** Not put on sale. */
  draft?: true;
  /** Buyers wait in a queue, which opens again some minutes after every start of the demo. */
  queue?: true;
  /** Sales open by themselves, this many days from now. */
  opensInDays?: number;
  /** Batches that sell one after the other before the price of the venue counts. For a show with one price. */
  batches?: { name: string; priceMinor: number; quantity: number }[];
}

export const rowsOf = (count: number, seats: number, grow = 0) =>
  Array.from({ length: count }, (_, i) => ({
    label: String.fromCharCode(65 + i),
    seats: seats + i * grow,
  }));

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
export const around = (radius: number, rotation: number) => {
  const angle = (rotation * Math.PI) / 180;
  return {
    x: -Math.sin(angle) * radius,
    y: Math.cos(angle) * radius - 28,
    rotation,
    curveRadius: radius,
  };
};

const club: Venue = {
  sections: [
    { name: 'Floor', kind: 'general_admission', priceMinor: 149_900, capacity: 600 },
    { name: 'Balcony', kind: 'general_admission', priceMinor: 249_900, capacity: 120 },
  ],
};

const backRoom: Venue = {
  stage: { label: 'Mic', shape: 'ellipse', x: 0, y: -4, width: 4, depth: 3 },
  sections: [
    {
      name: 'Chairs',
      kind: 'reserved',
      priceMinor: 0,
      rows: rowsOf(6, 10),
      placement: { x: 0, y: 0, rotation: 0, curveRadius: 18 },
    },
  ],
};

/** `rows` rows of `seats` chairs in front of a stage. */
const smallRoom = (rows: number, seats: number, priceMinor: number): Venue => ({
  stage: { label: 'Stage', shape: 'rectangle', x: 0, y: -4, width: 8, depth: 3 },
  sections: [
    {
      name: 'Chairs',
      kind: 'reserved',
      priceMinor,
      rows: rowsOf(rows, seats),
      placement: { x: 0, y: 0, rotation: 0, curveRadius: 18 },
    },
  ],
});

const standingRoom = (capacity: number, priceMinor: number): Venue => ({
  sections: [{ name: 'Floor', kind: 'general_admission', priceMinor, capacity }],
});

/** The same house at other prices. */
const priced = ({ sections, ...venue }: Venue, prices: Record<number, number>): Venue => ({
  ...venue,
  sections: sections.map((section) => ({ ...section, priceMinor: prices[section.priceMinor]! })),
});

const lawn: Venue = {
  sections: [
    { name: 'Jetty', kind: 'general_admission', priceMinor: 249_900, capacity: 700 },
    { name: 'Deck with dinner', kind: 'general_admission', priceMinor: 699_900, capacity: 80 },
  ],
};

/** Days are counted in India, whatever this computer thinks. */
export const INDIA_MS = 5.5 * 3_600_000;

/** An evening in India, this many days from today. */
export const inDays = (days: number, hour = 20): string => {
  const date = new Date(Date.now() + INDIA_MS + days * 86_400_000);
  date.setUTCHours(hour - 6, 30, 0, 0);
  return date.toISOString();
};

/** The next Saturday (6) or Sunday (7) that is not today. */
export const nextWeekend = (day: 6 | 7, hour: number, weeks = 0): string => {
  const today = new Date(Date.now() + INDIA_MS).getUTCDay() || 7;
  return inDays(((day - today + 6) % 7) + 1 + weeks * 7, hour);
};

export const SHOWS: DemoShow[] = [
  {
    name: 'One Night, No Encore',
    type: 'indie-and-rock',
    venueName: 'The Upper Room',
    city: 'Mumbai',
    startsAt: inDays(63, 21),
    venue: smallRoom(8, 14, 299_900),
    groupsSold: 0,
    queue: true,
    description:
      'A hundred and twelve chairs, one band and a set they will never play again. No phones, no recording, no second date.',
  },
  {
    name: 'First Mango Festival',
    type: 'food-festivals',
    venueName: 'Roof Garden',
    city: 'Mumbai',
    startsAt: inDays(84, 16),
    hours: 6,
    venue: standingRoom(400, 79_900),
    groupsSold: 0,
    opensInDays: 2,
    batches: [{ name: 'Early bird', priceMinor: 59_900, quantity: 150 }],
    description:
      'Forty kinds of mango, six bands and a chutney contest with real judges. Come hungry and in old clothes.',
  },
  // Created as a coming event, because nothing can be sold for a past one, and moved into the past afterwards
  {
    name: 'Monsoon Jazz',
    type: 'jazz-and-blues',
    venueName: 'The Back Room',
    city: 'Mumbai',
    startsAt: inDays(3),
    venue: smallRoom(6, 10, 120_000),
    groupsSold: 0,
    description:
      'Two sets of small-band jazz while the rain does the percussion. Sixty chairs, no bad ones.',
  },
  {
    name: 'Vinyl Night',
    type: 'club-nights',
    venueName: 'Unit 9',
    city: 'Mumbai',
    startsAt: inDays(9, 21),
    venue: standingRoom(40, 60_000),
    groupsSold: 0,
    description:
      'Bring one record and hear it played loud, start to finish. The room votes for the last song. Doors close when the needle drops.',
  },
  {
    name: 'Ghazals in the Round',
    type: 'ghazal-and-sufi',
    venueName: 'The Back Room',
    city: 'Mumbai',
    startsAt: inDays(14),
    venue: smallRoom(6, 10, 150_000),
    groupsSold: 0,
    description:
      'One voice, a harmonium and a tabla, with the audience on every side. Requests are written on paper and passed forward.',
  },
  {
    name: 'Kathak by Candlelight',
    type: 'classical-and-folk-dance',
    venueName: 'Rang Bhavan',
    city: 'Mumbai',
    startsAt: inDays(49, 19),
    venue: playhouse,
    groupsSold: 12,
    description:
      'Seven dancers, two hundred candles and live percussion. The second half is improvised with the musicians. About 90 minutes with an interval.',
  },
  {
    name: 'Mumbai v Chennai',
    type: 'matches',
    venueName: 'Harbour Ground',
    city: 'Mumbai',
    startsAt: inDays(42),
    venue: stadium(),
    groupsSold: 60,
    description:
      'Twenty overs a side under lights. Gates open three hours before the first ball, and the upper tier gets the sea breeze.',
  },
  {
    name: 'Open Mic Sunday',
    type: 'comedy-open-mics',
    venueName: 'The Back Room',
    city: 'Mumbai',
    startsAt: inDays(28, 19),
    venue: backRoom,
    groupsSold: 2,
    description:
      'Twelve people try five new minutes each. Some of it works. Free to watch, but the chairs run out.',
  },
  {
    name: 'Basement Techno',
    type: 'electronic',
    venueName: 'Unit 9',
    city: 'Mumbai',
    startsAt: inDays(35, 23),
    hours: 5,
    venue: club,
    groupsSold: 0,
    description:
      'Four hours in the dark with three residents and one guest. The balcony has seats and water. For people over 21.',
  },
  {
    name: 'Garba on the Pier',
    type: 'garba',
    venueName: 'Pier Four',
    city: 'Mumbai',
    startsAt: inDays(56, 19),
    venue: club,
    groupsSold: 0,
    description:
      'Live dhol, a wooden floor over the water and a circle that never quite stops. Beginners get a lesson in the first half hour.',
  },
  {
    name: 'Midnight Qawwali',
    type: 'ghazal-and-sufi',
    venueName: 'Rang Bhavan',
    city: 'Mumbai',
    startsAt: inDays(21, 21),
    doorsHours: 1,
    venue: playhouse,
    groupsSold: 24,
    description:
      'Nine singers and a night that ends when they do. The first half is seated, the second rarely stays that way.',
    people: {
      performers: [
        { name: 'Zoya Mirani', role: 'Voice' },
        { name: 'Brothers of the Seventh Lane', role: 'Voices and harmonium' },
        { name: 'Kabir Thale', role: 'Tabla' },
      ],
      sponsors: [
        { name: 'Half Past Chai', role: 'Tea in the interval', link: 'https://chai.example' },
      ],
    },
  },
  {
    name: 'Holi on the Roof',
    type: 'holi',
    venueName: 'Roof Garden',
    city: 'Mumbai',
    startsAt: inDays(70, 16),
    venue: standingRoom(250, 99_900),
    groupsSold: 0,
    draft: true,
    description:
      'Dry colours, cold thandai and the whole skyline. Wear something you do not want back.',
  },
];

export const HARBOUR_SHOWS: DemoShow[] = [
  {
    name: 'Sufi by the Sea',
    type: 'ghazal-and-sufi',
    venueName: 'Lighthouse Steps',
    city: 'Goa',
    startsAt: inDays(18),
    venue: smallRoom(8, 14, 110_000),
    groupsSold: 3,
    description:
      'Songs at the foot of the old lighthouse, started at dusk and finished by torchlight. Bring a shawl.',
  },
  {
    name: 'Late Ferry Disco',
    type: 'club-nights',
    venueName: 'Ferry Shed',
    city: 'Goa',
    startsAt: inDays(33, 22),
    hours: 4,
    venue: standingRoom(180, 79_900),
    groupsSold: 0,
    boxOffice: 50,
    batches: [
      { name: 'First boat', priceMinor: 49_900, quantity: 40 },
      { name: 'Second boat', priceMinor: 64_900, quantity: 60 },
    ],
    description:
      'The last ferry leaves without you. Disco and boogie in a shed that still smells of rope, until two in the morning.',
  },
  {
    name: 'Lantern Tide',
    type: 'music-festivals',
    venueName: 'Long Jetty',
    city: 'Goa',
    startsAt: inDays(63, 17),
    hours: 7,
    doorsHours: 1,
    venue: lawn,
    groupsSold: 0,
    orders: { tickets: 9, each: 3 },
    description:
      'A thousand paper lanterns, six bands and one long table by the water. The deck includes dinner. Runs from sunset to midnight.',
    people: {
      performers: [
        'Salt Radio',
        'The Paper Boats',
        'Zoya Mirani',
        'Low Tide Brass',
        'Monsoon Postcards',
        'Kites After Dark',
        'DJ Farola',
      ].map((name) => ({ name })),
      sponsors: [
        { name: 'Lighthouse Biscuits', link: 'https://biscuits.example' },
        { name: 'Ferry Shed Records' },
      ],
    },
  },
  {
    name: 'Catch and Cook Morning',
    type: 'cooking',
    venueName: 'Ferry Shed Kitchen',
    city: 'Goa',
    startsAt: inDays(12, 8),
    venue: standingRoom(20, 280_000),
    groupsSold: 0,
    orders: { tickets: 18, each: 3 },
    description:
      'Meet the boats, pick a fish, and cook it with someone who has done it for forty years. Lunch is what you made.',
  },
];

export const THIRD_BELL_SHOWS: DemoShow[] = [
  {
    name: 'The Last Tram Home',
    type: 'plays',
    venueName: 'Third Bell Playhouse',
    city: 'Kolkata',
    startsAt: inDays(16, 19),
    venue: priced(playhouse, { 180_000: 75_000, 90_000: 35_000 }),
    groupsSold: 0,
    orders: { tickets: 12, each: 3 },
    description:
      'Eleven strangers miss the last tram and have until morning to explain themselves. A new play in two acts, in English and Bangla.',
  },
  {
    name: 'Paper Moustache',
    type: 'plays',
    venueName: 'Third Bell Playhouse',
    city: 'Kolkata',
    startsAt: inDays(1, 19),
    venue: priced(playhouse, { 180_000: 49_900, 90_000: 49_900 }),
    groupsSold: 0,
    orders: { tickets: 16, each: 4 },
    description:
      'A small-town detective, a missing sweet shop and a very bad disguise. A comedy for anyone over eight, 80 minutes without an interval.',
  },
  {
    name: "The Clockmaker's Umbrella",
    type: 'plays',
    venueName: 'Banyan Hall',
    city: 'Delhi',
    startsAt: inDays(25, 19),
    venue: smallRoom(8, 14, 125_000),
    groupsSold: 0,
    orders: { tickets: 24, each: 4 },
    description:
      'It has rained for nine years, and one man knows why. Told with four actors, shadow puppets and real water in the front row.',
  },
  {
    name: 'Nobody Asked, Didi',
    type: 'stand-up',
    venueName: 'Banyan Hall',
    city: 'Delhi',
    startsAt: nextWeekend(6, 20),
    venue: smallRoom(8, 14, 49_900),
    groupsSold: 0,
    orders: { tickets: 20, each: 4 },
    description:
      'An hour of stand-up about elder sisters, by one, tested on hers. In Hindi, mostly.',
  },
  {
    name: 'Maps of a Lost River',
    type: 'lectures',
    venueName: 'Reading Room Twelve',
    city: 'Kolkata',
    startsAt: inDays(11, 18),
    venue: standingRoom(80, 0),
    groupsSold: 0,
    orders: { tickets: 14, each: 2 },
    description:
      'Three hundred years of maps show a river that is no longer there. A cartographer walks us along it, with the originals on the table.',
  },
  {
    name: 'Monsoon Footwork',
    type: 'contemporary-dance',
    venueName: 'Banyan Hall',
    city: 'Delhi',
    startsAt: inDays(38, 18),
    hours: 1.5,
    venue: smallRoom(8, 14, 80_000),
    groupsSold: 0,
    description:
      'Contemporary dance on a wet floor, set to the sound of the dancers themselves. Forty-five minutes, then questions.',
  },
  {
    name: 'Winter Courtyard Weekend',
    type: 'fairs-and-markets',
    venueName: 'Old Haveli Lawn',
    city: 'Delhi',
    startsAt: nextWeekend(6, 12, 6),
    days: 2,
    hours: 10,
    doorsHours: 1,
    venue: standingRoom(900, 199_900),
    groupsSold: 0,
    orders: { tickets: 15, each: 3 },
    description:
      'Two days of food stalls, folk bands and bonfires in an old courtyard. One ticket covers both days.',
  },
];

/** The same day and time in each of the weeks after this one. */
const weeklyAfter = (first: string, weeks: number) =>
  Array.from({ length: weeks }, (_, week) =>
    new Date(Date.parse(first) + (week + 1) * 7 * 86_400_000).toISOString(),
  );
const SATURDAY = nextWeekend(6, 6);

export const SLOW_HANDS_SHOWS: DemoShow[] = [
  {
    name: 'Fog Fort Trek',
    type: 'treks',
    venueName: 'Fog Fort Base Village',
    city: 'Lonavala',
    startsAt: SATURDAY,
    moreDates: weeklyAfter(SATURDAY, 11),
    hours: 8,
    venue: standingRoom(30, 149_900),
    groupsSold: 0,
    orders: { tickets: 12, each: 3 },
    description:
      'Up through the clouds to an old fort and back before the evening. Tea at the top, lunch in the village. Easy enough for a first trek.',
  },
  {
    name: 'Block Print in a Morning',
    type: 'art-and-craft',
    venueName: 'Indigo Yard',
    city: 'Jaipur',
    startsAt: nextWeekend(7, 10),
    venue: standingRoom(24, 180_000),
    groupsSold: 0,
    orders: { tickets: 8, each: 2 },
    description:
      'Carve a small block, mix your own indigo and print two metres of cotton to take home. No experience needed.',
  },
  {
    name: 'Blue Pottery for Beginners',
    type: 'art-and-craft',
    venueName: 'Indigo Yard Kiln',
    city: 'Jaipur',
    startsAt: inDays(19, 11),
    venue: standingRoom(16, 220_000),
    groupsSold: 0,
    orders: { tickets: 16, each: 4 },
    description:
      'Shape, paint and glaze a bowl with a potter from the old city. We fire it and send it to you two weeks later.',
  },
  {
    name: 'Night Sky for City People',
    type: 'camping',
    venueName: 'Tin Roof Loft',
    city: 'Bengaluru',
    startsAt: inDays(8, 20),
    venue: standingRoom(60, 14_900),
    groupsSold: 0,
    orders: { tickets: 10, each: 2 },
    description:
      'What you can still see between the buildings, and how to find it. We go up to the roof for the second half if the clouds allow.',
  },
  {
    name: 'Lotus Lake Ten K',
    type: 'runs-and-rides',
    venueName: 'Lotus Lake Track',
    city: 'Bengaluru',
    startsAt: inDays(30, 6),
    venue: standingRoom(1_500, 99_900),
    groupsSold: 0,
    orders: { tickets: 12, each: 3 },
    description:
      'Ten flat kilometres around the lake, started before the heat. Breakfast for everyone who finishes, however long it takes.',
  },
  {
    name: 'Sitar Supper on the Terrace',
    type: 'indian-classical',
    venueName: 'Marigold Terrace',
    city: 'Jaipur',
    startsAt: inDays(40, 19),
    venue: smallRoom(4, 8, 1_250_000),
    groupsSold: 0,
    orders: { tickets: 6, each: 2 },
    description:
      'Thirty-two guests, five courses and one sitar, above the old city as the lights come on. Vegetarian menu.',
  },
  {
    name: 'The Great Book Swap',
    suggestedType: 'Book swap',
    venueName: 'Tin Roof Loft',
    city: 'Bengaluru',
    startsAt: inDays(22, 11),
    venue: standingRoom(60, 0),
    groupsSold: 0,
    orders: { tickets: 9, each: 3 },
    description:
      'Bring three books you loved and leave with three you have not read. Tea is on us.',
  },
];
