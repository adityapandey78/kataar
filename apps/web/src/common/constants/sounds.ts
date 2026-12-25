import type { ValueOf } from '@kataar/shared';
import type { SoundPart } from '@/common/types/sound';

export const SOUND_PART = { TONE: 'tone', NOISE: 'noise' } as const;

export const SOUND = {
  /** A raised button goes down. */
  PRESS: 'press',
  /** A seat is chosen. */
  SEAT: 'seat',
  /** And given back. */
  DROP: 'drop',
  /** No further. */
  LIMIT: 'limit',
  /** The seats are held. */
  HOLD: 'hold',
  /** The ticket slides out in the three pulls of `.print` in globals.css, and is torn off by hand. */
  PRINT: 'print',
  /** An event goes on sale. */
  STAMP: 'stamp',
  /** It is your turn: the one sound somebody waits for, so it is twice as loud as the rest. */
  BELL: 'bell',
} as const;
export type Sound = ValueOf<typeof SOUND>;

/** A key of a good keyboard in a quiet room: it goes down, and comes back up. */
const key = (pitch: number, loud: number, at = 0): SoundPart[] => [
  [SOUND_PART.TONE, at, 36, 420 * pitch, 300 * pitch, 0.6 * loud, 2],
  [SOUND_PART.NOISE, at, 11, 1100 * pitch, 800 * pitch, 0.4 * loud, 1.5],
  [SOUND_PART.NOISE, at + 52, 8, 1500 * pitch, 1300 * pitch, 0.12 * loud, 1.5],
];

/** Ticket card slides out of its slot. */
const slide = (at: number, lasts: number): SoundPart => [
  SOUND_PART.NOISE,
  at,
  lasts,
  900,
  1500,
  0.22,
  lasts / 3,
];

/** Two hands tear the card slowly. One fibre after another gives way, never evenly, or it is a zip and not paper. Then the ticket comes free. */
const tear = (at: number): SoundPart[] => [
  ...Array.from({ length: 24 }, (_, fibre): SoundPart => [
    SOUND_PART.NOISE,
    at + fibre * 15 + ((fibre * 11) % 9),
    9 + ((fibre * 5) % 8),
    1200 + ((fibre * 7) % 6) * 210,
    1000,
    0.34 + ((fibre * 5) % 4) * 0.13,
  ]),
  [SOUND_PART.NOISE, at, 370, 900, 2100, 0.4, 130],
  [SOUND_PART.NOISE, at + 365, 95, 900, 500, 0.5, 14],
];

/** What Kataar sounds like: soft keys and ticket paper. Every sound answers a press, is short, and says nothing that cannot also be seen. */
export const SOUNDS: Readonly<Record<Sound, SoundPart[]>> = {
  [SOUND.PRESS]: key(1, 0.25),
  [SOUND.SEAT]: key(1.25, 0.4),
  [SOUND.DROP]: key(0.84, 0.25),
  [SOUND.LIMIT]: [...key(0.75, 0.35), ...key(0.75, 0.25, 120)],
  [SOUND.HOLD]: [...key(1, 0.35), ...key(1.5, 0.4, 100)],
  [SOUND.PRINT]: [slide(0, 210), slide(360, 240), slide(780, 330), ...tear(1210)],
  [SOUND.STAMP]: [...key(0.67, 0.5), ...key(1, 0.25, 70)],
  [SOUND.BELL]: [...key(1, 0.8), ...key(1.25, 0.8, 170), ...key(1.5, 0.8, 340)],
};

/** Felt and not heard, on phones that can. */
export const BUZZES: Readonly<Partial<Record<Sound, number[]>>> = {
  [SOUND.SEAT]: [10],
  [SOUND.LIMIT]: [20, 40, 20],
  [SOUND.HOLD]: [30],
  [SOUND.PRINT]: [20, 60, 20],
  [SOUND.STAMP]: [40],
  [SOUND.BELL]: [200, 100, 200],
};
