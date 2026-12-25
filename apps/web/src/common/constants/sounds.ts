/**
 * A tone rings, noise brushes or crackles. In milliseconds and hertz; a part glides from one pitch to the other while it dies away.
 * `soft` is how long it takes to get loud: under 2 ms the ear hears an edge.
 */
export type Part = [
  kind: 'noise' | 'tone',
  at: number,
  lasts: number,
  from: number,
  to: number,
  loud: number,
  soft?: number,
];

/** A key of a good keyboard in a quiet room: it goes down, and comes back up. */
const key = (pitch: number, loud: number, at = 0): Part[] => [
  ['tone', at, 36, 420 * pitch, 300 * pitch, 0.6 * loud, 2],
  ['noise', at, 11, 1100 * pitch, 800 * pitch, 0.4 * loud, 1.5],
  ['noise', at + 52, 8, 1500 * pitch, 1300 * pitch, 0.12 * loud, 1.5],
];

/** Ticket card slides out of its slot. */
const slide = (at: number, lasts: number): Part => ['noise', at, lasts, 900, 1500, 0.22, lasts / 3];

/** Two hands tear the card slowly. One fibre after another gives way, never evenly, or it is a zip and not paper. Then the ticket comes free. */
const tear = (at: number): Part[] => [
  ...Array.from({ length: 24 }, (_, fibre): Part => [
    'noise',
    at + fibre * 15 + ((fibre * 11) % 9),
    9 + ((fibre * 5) % 8),
    1200 + ((fibre * 7) % 6) * 210,
    1000,
    0.34 + ((fibre * 5) % 4) * 0.13,
  ]),
  ['noise', at, 370, 900, 2100, 0.4, 130],
  ['noise', at + 365, 95, 900, 500, 0.5, 14],
];

/** What Kataar sounds like: soft keys and ticket paper. Every sound answers a press, is short, and says nothing that cannot also be seen. */
export const SOUNDS = {
  /** A raised button goes down. */
  press: key(1, 0.25),
  /** A seat is chosen. */
  seat: key(1.25, 0.4),
  /** And given back. */
  drop: key(0.84, 0.25),
  /** No further. */
  limit: [...key(0.75, 0.35), ...key(0.75, 0.25, 120)],
  /** The seats are held. */
  hold: [...key(1, 0.35), ...key(1.5, 0.4, 100)],
  /** The ticket slides out in the three pulls of `.print` in globals.css, and is torn off by hand. */
  print: [slide(0, 210), slide(360, 240), slide(780, 330), ...tear(1210)],
  /** An event goes on sale. */
  stamp: [...key(0.67, 0.5), ...key(1, 0.25, 70)],
  /** It is your turn: the one sound somebody waits for, so it is twice as loud as the rest. */
  bell: [...key(1, 0.8), ...key(1.25, 0.8, 170), ...key(1.5, 0.8, 340)],
} satisfies Record<string, Part[]>;

export type Sound = keyof typeof SOUNDS;

/** Felt and not heard, on phones that can. */
export const BUZZES: Readonly<Partial<Record<Sound, number[]>>> = {
  seat: [10],
  limit: [20, 40, 20],
  hold: [30],
  print: [20, 60, 20],
  stamp: [40],
  bell: [200, 100, 200],
};
