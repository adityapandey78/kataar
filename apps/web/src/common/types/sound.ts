import type { ValueOf } from '@kataar/shared';
import type { SOUND_PART } from '@/common/constants/sounds';

/**
 * A tone rings, noise brushes or crackles. In milliseconds and hertz; a part glides from one pitch to the other while it dies away.
 * `soft` is how long it takes to get loud: under 2 ms the ear hears an edge.
 */
export type SoundPart = [
  kind: ValueOf<typeof SOUND_PART>,
  at: number,
  lasts: number,
  from: number,
  to: number,
  loud: number,
  soft?: number,
];
