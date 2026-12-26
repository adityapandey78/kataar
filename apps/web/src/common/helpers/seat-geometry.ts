import type { Placement, SeatMap, SeatMapRow, Stage } from '@/common/types/event';
import type { Box, FoundSeat, PlacedSection, Point } from '@/common/types/helpers';

// One unit is the width of a seat; y grows downward.

export const SEAT_DRAWING = {
  strokes: 'M2.5 8.75v5h15v-5M5 15v3.75M15 15v3.75',
  solid: 'M6.25 10V3.75a2.5 2.5 0 0 1 2.5-2.5h2.5a2.5 2.5 0 0 1 2.5 2.5V10z',
};

export const ROW_PITCH = 1.2;
const EDGE_STEP = 2;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** The point `along` seats to the side of a section's middle and `depth` behind its front row, and which way it is turned. */
export const pointInSection = (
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

const locateInSection = (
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
  const middleSeat = ((rows[row]?.seats ?? 1) - 1) / 2;
  return pointInSection(placement, seat - middleSeat, row * ROW_PITCH);
};

/** Null when the venue has no map. */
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
    centre: sectionCentre(rows, placement),
    box: boxAround(outline),
  };
};

const sectionDepth = (rows: SeatMapRow[], placement: Placement): number =>
  rows.length > 0 ? (rows.length - 1) * ROW_PITCH : (placement.depth ?? 0);

/** It does not move with the section's curve. */
export const sectionCentre = (rows: SeatMapRow[], placement: Placement) =>
  pointInSection(placement, 0, sectionDepth(rows, placement) / 2);

const outlineOf = (placement: Placement, rows: SeatMapRow[]): Point[] => {
  // A standing section is one deep row
  const bands =
    rows.length > 0
      ? rows.map((row, index) => ({
          halfWidth: row.seats / 2 + 0.3,
          front: (index - 0.5) * ROW_PITCH,
          back: (index + 0.5) * ROW_PITCH,
        }))
      : [{ halfWidth: (placement.width ?? 0) / 2, front: 0, back: placement.depth ?? 0 }];
  const firstBand = bands[0]!;
  const lastBand = bands.at(-1)!;
  const edgeAcross = (halfWidth: number, depth: number) => {
    const steps = placement.curveRadius ? Math.max(1, Math.ceil((halfWidth * 2) / EDGE_STEP)) : 1;
    return Array.from({ length: steps + 1 }, (_, step) =>
      pointInSection(placement, -halfWidth + (step / steps) * halfWidth * 2, depth),
    );
  };
  const edgeAlongSide = (side: 1 | -1) =>
    bands.flatMap(({ halfWidth, front, back }) => [
      pointInSection(placement, side * halfWidth, front),
      pointInSection(placement, side * halfWidth, back),
    ]);
  return [
    ...edgeAcross(firstBand.halfWidth, firstBand.front),
    ...edgeAlongSide(1),
    ...edgeAcross(lastBand.halfWidth, lastBand.back).toReversed(),
    ...edgeAlongSide(-1).toReversed(),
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
  const nearestInEach = sections.map(({ placement, rows }) => {
    const { along, depth } = locateInSection(placement, point);
    const nearestDepth = Math.min(Math.max(0, depth), sectionDepth(rows, placement));
    const row = rows[Math.round(nearestDepth / ROW_PITCH)];
    const halfWidth = row ? (row.seats - 1) / 2 : (placement.width ?? 0) / 2;
    const nearestAlong = Math.min(halfWidth, Math.max(-halfWidth, along));
    return pointInSection(placement, nearestAlong, nearestDepth);
  });
  const distance = ({ x, y }: Point) => Math.hypot(x - point.x, y - point.y);
  return nearestInEach.toSorted((a, b) => distance(a) - distance(b))[0] ?? point;
};

/** Solved, not searched, so 50,000 seats cost nothing. */
export const findAtPoint = (
  sections: PlacedSection[],
  point: Point,
): { section: PlacedSection; seat: FoundSeat | null } | null => {
  for (const section of sections) {
    if (!isInBox(section.box, point)) {
      continue;
    }
    if (section.rows.length === 0) {
      if (isInStandingArea(section.placement, point)) {
        return { section, seat: null };
      }
      continue;
    }
    const seat = findSeat(section, point);
    if (seat) {
      return { section, seat };
    }
  }
  return null;
};

const isInBox = ({ left, right, top, bottom }: Box, { x, y }: Point): boolean =>
  x >= left && x <= right && y >= top && y <= bottom;

const isInStandingArea = (placement: Placement, point: Point): boolean => {
  const { along, depth } = locateInSection(placement, point);
  return (
    depth >= 0 && depth <= (placement.depth ?? 0) && Math.abs(along) <= (placement.width ?? 0) / 2
  );
};

const findSeat = ({ placement, rows }: PlacedSection, point: Point): FoundSeat | null => {
  const { along, depth } = locateInSection(placement, point);
  const row = rows[Math.round(depth / ROW_PITCH)];
  if (!row) {
    return null;
  }
  const offset = Math.round(along + (row.seats - 1) / 2);
  const isInRow = offset >= 0 && offset < row.seats;
  return isInRow ? { index: row.firstIndex + offset, row: row.label, number: offset + 1 } : null;
};
