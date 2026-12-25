import type { Placement, SeatMap, SeatMapRow, Stage } from '@/common/types/event';

// Works out where every seat is from the few numbers an organizer gives per section, and which seat is under a point.
// One unit is the width of a seat; y grows downward.

/** A chair from the front, in a square of 20: the icon, and a picked seat on the venue map. */
export const SEAT_DRAWING = {
  strokes: 'M2.5 8.75v5h15v-5M5 15v3.75M15 15v3.75',
  solid: 'M6.25 10V3.75a2.5 2.5 0 0 1 2.5-2.5h2.5a2.5 2.5 0 0 1 2.5 2.5V10z',
};

export interface Point {
  x: number;
  y: number;
}
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** From one row to the next. */
export const ROW_PITCH = 1.2;
/** How finely curved edges are drawn. */
const EDGE_STEP = 2;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** The point `along` seats to the side of a section's middle and `depth` behind its front row, and which way it is turned. */
export const pointIn = (
  { x, y, rotation, curveRadius }: Placement,
  along: number,
  depth: number,
): Point & { rotation: number } => {
  const angle = curveRadius ? along / (curveRadius + depth) : 0;
  const side = curveRadius ? (curveRadius + depth) * Math.sin(angle) : along;
  const back = curveRadius ? (curveRadius + depth) * Math.cos(angle) - curveRadius : depth;
  const turn = radians(rotation);
  return {
    x: x + side * Math.cos(turn) - back * Math.sin(turn),
    y: y + side * Math.sin(turn) + back * Math.cos(turn),
    rotation: turn - angle,
  };
};

/** The opposite of `pointIn`. */
const placeOf = (
  { x, y, rotation, curveRadius }: Placement,
  point: Point,
): { along: number; depth: number } => {
  const turn = radians(rotation);
  const side = (point.x - x) * Math.cos(turn) + (point.y - y) * Math.sin(turn);
  const back = (point.y - y) * Math.cos(turn) - (point.x - x) * Math.sin(turn);
  if (!curveRadius) {
    return { along: side, depth: back };
  }
  const radius = Math.hypot(side, back + curveRadius);
  return { along: Math.atan2(side, back + curveRadius) * radius, depth: radius - curveRadius };
};

export const seatPosition = (
  placement: Placement,
  rows: SeatMapRow[],
  row: number,
  seat: number,
): Point & { rotation: number } => {
  return pointIn(placement, seat - ((rows[row]?.seats ?? 1) - 1) / 2, row * ROW_PITCH);
};

export interface PlacedSection {
  id: string;
  placement: Placement;
  rows: SeatMapRow[];
  outline: Point[];
  centre: Point;
  box: Box;
}

/** The sections of a venue that has a map; null when it has none. */
export const placeSections = ({ sections }: SeatMap): PlacedSection[] | null => {
  const placed = sections.flatMap(({ id, rows, placement }) =>
    placement ? [placeSection(id, rows, placement)] : [],
  );
  return placed.length > 0 && placed.length === sections.length ? placed : null;
};

export const placeSection = (
  id: string,
  rows: SeatMapRow[],
  placement: Placement,
): PlacedSection => {
  const outline = outlineOf(placement, rows);
  return {
    id,
    rows,
    placement,
    outline,
    centre: centreOf(rows, placement),
    box: boxAround(outline),
  };
};

/** The middle of a section. It does not move with the section's curve. */
export const centreOf = (rows: SeatMapRow[], placement: Placement) =>
  pointIn(
    placement,
    0,
    (rows.length > 0 ? (rows.length - 1) * ROW_PITCH : (placement.depth ?? 0)) / 2,
  );

/** The section's edge, half a seat outside its outermost seats. */
const outlineOf = (placement: Placement, rows: SeatMapRow[]): Point[] => {
  // A standing section is one deep row
  const bands =
    rows.length > 0
      ? rows.map((row, i) => ({
          half: row.seats / 2 + 0.3,
          from: (i - 0.5) * ROW_PITCH,
          to: (i + 0.5) * ROW_PITCH,
        }))
      : [{ half: (placement.width ?? 0) / 2, from: 0, to: placement.depth ?? 0 }];
  const front = bands[0]!;
  const back = bands.at(-1)!;
  const across = (half: number, depth: number) => {
    const steps = placement.curveRadius ? Math.max(1, Math.ceil((half * 2) / EDGE_STEP)) : 1;
    return Array.from({ length: steps + 1 }, (_, i) =>
      pointIn(placement, -half + (i / steps) * half * 2, depth),
    );
  };
  const rightSide = bands.flatMap(({ half, from, to }) => [
    pointIn(placement, half, from),
    pointIn(placement, half, to),
  ]);
  const leftSide = bands.flatMap(({ half, from, to }) => [
    pointIn(placement, -half, from),
    pointIn(placement, -half, to),
  ]);
  return [
    ...across(front.half, front.from),
    ...rightSide,
    ...across(back.half, back.to).toReversed(),
    ...leftSide.toReversed(),
  ].map(({ x, y }) => ({ x, y }));
};

export const stageBox = ({ x, y, width, depth }: Stage): Box => {
  return { left: x - width / 2, right: x + width / 2, top: y - depth / 2, bottom: y + depth / 2 };
};

export const cornersOf = ({ left, top, right, bottom }: Box): Point[] => [
  { x: left, y: top },
  { x: right, y: bottom },
];

export const boxAround = (points: Point[]): Box => {
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const { x, y } of points) {
    box.left = Math.min(box.left, x);
    box.top = Math.min(box.top, y);
    box.right = Math.max(box.right, x);
    box.bottom = Math.max(box.bottom, y);
  }
  return box;
};

/** The point itself where there are seats or places, and otherwise about the nearest one that has them. */
export const nearestSeats = (sections: PlacedSection[], point: Point): Point => {
  const near = sections.map(({ placement, rows }) => {
    const { along, depth } = placeOf(placement, point);
    const deep = Math.min(
      Math.max(0, depth),
      rows.length > 0 ? (rows.length - 1) * ROW_PITCH : (placement.depth ?? 0),
    );
    const row = rows[Math.round(deep / ROW_PITCH)];
    const reach = row ? (row.seats - 1) / 2 : (placement.width ?? 0) / 2;
    return pointIn(placement, Math.min(reach, Math.max(-reach, along)), deep);
  });
  const farFrom = ({ x, y }: Point) => Math.hypot(x - point.x, y - point.y);
  return near.toSorted((a, b) => farFrom(a) - farFrom(b))[0] ?? point;
};

/** What is under a point: a section, and the seat in it when there is one. Solved, not searched, so 50,000 seats cost nothing. */
export const hit = (
  sections: PlacedSection[],
  point: Point,
): {
  section: PlacedSection;
  seat: { index: number; row: string; number: number } | null;
} | null => {
  for (const section of sections) {
    const { placement, rows, box } = section;
    if (point.x < box.left || point.x > box.right || point.y < box.top || point.y > box.bottom) {
      continue;
    }
    const { along, depth } = placeOf(placement, point);
    if (rows.length === 0) {
      if (
        depth >= 0 &&
        depth <= (placement.depth ?? 0) &&
        Math.abs(along) <= (placement.width ?? 0) / 2
      ) {
        return { section, seat: null };
      }
      continue;
    }
    const row = rows[Math.round(depth / ROW_PITCH)];
    if (!row) {
      continue;
    }
    const offset = Math.round(along + (row.seats - 1) / 2);
    if (offset >= 0 && offset < row.seats) {
      return {
        section,
        seat: { index: row.firstIndex + offset, row: row.label, number: offset + 1 },
      };
    }
  }
  return null;
};
