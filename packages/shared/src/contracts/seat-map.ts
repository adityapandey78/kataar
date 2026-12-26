import type { StageShape } from '../constants/event.ts';

/** One unit is the width of a seat; y grows downward, as on a screen. */
export interface Placement {
  /** The middle of the front row. */
  x: number;
  y: number;
  /** Clockwise degrees. At 0 the section faces up the map, with its rows going down. */
  rotation: number;
  /** Rows bend around a point this far in front of the first row. Straight when absent. */
  curveRadius?: number | undefined;
  width?: number | undefined;
  depth?: number | undefined;
}

/** What everyone faces: a stage, a field, a ring. `x` and `y` are its centre. */
export interface Stage {
  label: string;
  shape: StageShape;
  x: number;
  y: number;
  width: number;
  depth: number;
}

export interface SeatMapRow {
  label: string;
  firstIndex: number;
  seats: number;
}

export interface SeatMap {
  seatCount: number;
  stage: Stage | null;
  /** Standing sections have no rows. `placement` is null for every section when the venue has no map. */
  sections: { id: string; rows: SeatMapRow[]; placement: Placement | null }[];
}
