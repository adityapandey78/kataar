import type { Box, PlacedSection } from '@/common/types/helpers';

export interface Seat {
  section: string;
  row: string;
  number: number;
}

export interface Show {
  /** As shown: what the visitor typed, or an example. */
  name: string;
  /** What the poster is drawn from. */
  seed: string;
  seat: Seat;
  setName(name: string): void;
  setSeed(seed: string): void;
  setSeat(seat: Seat): void;
}

export interface Ground {
  box: Box;
  blocks: { section: PlacedSection; seats: Path2D; count: number; ink: string }[];
}
