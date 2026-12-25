import {
  type Json,
  MAP_EDGE,
  type Placement,
  type Stage,
  STAGE_SHAPE,
  type VenueDetails,
} from '@kataar/shared';
import {
  type Box,
  boxAround,
  centreOf,
  cornersOf,
  placeSection,
  type Point,
  pointIn,
  ROW_PITCH,
  stageBox,
} from '@/common/helpers/seat-geometry';
import type { SeatMapRow } from '@/common/types/event';

// The rules of the map editor. A drawing is never changed in place, so that each step can be taken back.

export interface DrawnSection {
  id: string;
  name: string;
  capacity: number;
  /** None for a standing section, whose size is part of its placement. */
  rows: SeatMapRow[];
}

export interface MapDrawing {
  stage: Stage | null;
  placements: Record<string, Placement>;
}

/** What can be chosen besides a section, whose id is a UUID. */
export const STAGE = 'stage';

/** Everything is moved in steps of half a seat, which also lines things up. */
const STEP = 0.5;
const TURN_STEP = 5;
/** Between the sections of a first drawing. */
const AISLE = 3;
const STAGE_DEPTH = 6;
/** A full circle would hide where a row begins. */
const FULLEST_BEND = 350;
/** Smaller crossings come from rounding: blocks that touch do not overlap. */
const TOUCHING = 1e-6;

const degrees = (radians: number) => (radians * 180) / Math.PI;
const radians = (angle: number) => (angle * Math.PI) / 180;
const round = (value: number) => Math.round(value * 100) / 100 + 0;
const onMap = (value: number) => Math.min(MAP_EDGE, Math.max(-MAP_EDGE, value));
const snapped = (value: number) => onMap(Math.round(value / STEP) * STEP + 0);
const longestRow = (rows: SeatMapRow[]) => Math.max(...rows.map(({ seats }) => seats));

export const drawnSections = (sections: Json<VenueDetails>['sections']): DrawnSection[] => {
  return sections.map(({ id, name, capacity, rows }) => {
    let firstIndex = 0;
    return {
      id,
      name,
      capacity,
      rows: rows.map((row) => ({ ...row, firstIndex: (firstIndex += row.seats) - row.seats })),
    };
  });
};

export const startingMap = (
  {
    stage,
    sections,
  }: Pick<Json<VenueDetails>, 'stage'> & {
    sections: { id: string; placement: Placement | null }[];
  },
  drawn: DrawnSection[],
): MapDrawing => {
  const placed = sections.flatMap(({ id, placement }) =>
    placement ? [[id, placement] as const] : [],
  );
  return placed.length > 0 ? { stage, placements: Object.fromEntries(placed) } : arranged(drawn);
};

/** Lines of sections in front of a stage, to start from. */
export const arranged = (sections: DrawnSection[]): MapDrawing => {
  const sized = sections.map(({ id, rows, capacity }) => {
    // A standing crowd: about two people in the space of three seats, twice as wide as deep
    const depth = Math.max(1, Math.round(Math.sqrt((capacity * 1.5) / 2)));
    return rows.length > 0
      ? {
          id,
          width: longestRow(rows) + 1,
          depth: rows.length * ROW_PITCH,
          front: ROW_PITCH / 2,
          size: {},
        }
      : { id, width: depth * 2, depth, front: 0, size: { width: depth * 2, depth } };
  });
  const widest = Math.max(...sized.map(({ width }) => width));
  const room = Math.max(
    widest,
    1.5 *
      Math.sqrt(
        sized.reduce((sum, { width, depth }) => sum + (width + AISLE) * (depth + AISLE), 0),
      ),
  );
  const lines: (typeof sized)[] = [];
  let used = Infinity;
  for (const section of sized) {
    if (used + AISLE + section.width > room) {
      lines.push([]);
      used = -AISLE;
    }
    lines.at(-1)!.push(section);
    used += AISLE + section.width;
  }
  const placements: Record<string, Placement> = {};
  let y = 0;
  for (const line of lines) {
    let x = -(line.reduce((sum, { width }) => sum + width, 0) + AISLE * (line.length - 1)) / 2;
    for (const { id, width, front, size } of line) {
      placements[id] = { x: round(x + width / 2), y: round(y + front), rotation: 0, ...size };
      x += width + AISLE;
    }
    y += Math.max(...line.map(({ depth }) => depth)) + AISLE;
  }
  return { stage: newStage(widest), placements };
};

const newStage = (widest: number, top = 0): Stage => ({
  label: 'Stage',
  shape: STAGE_SHAPE.RECTANGLE,
  x: 0,
  y: round(onMap(top - AISLE - STAGE_DEPTH / 2)),
  width: Math.max(4, Math.round(widest * 0.7)),
  depth: STAGE_DEPTH,
});

const withPlacement = (
  drawing: MapDrawing,
  id: string,
  change: (placement: Placement) => Placement,
): MapDrawing => {
  const placement = drawing.placements[id];
  return placement
    ? { ...drawing, placements: { ...drawing.placements, [id]: change(placement) } }
    : drawing;
};

export const withStage = (drawing: MapDrawing, sections: DrawnSection[]): MapDrawing => {
  const { left, right, top } = boxOf({ ...drawing, stage: null }, sections);
  return {
    ...drawing,
    stage: { ...newStage(Math.min(60, right - left), top), x: round((left + right) / 2) },
  };
};

/** Everything that is drawn. */
export const boxOf = ({ stage, placements }: MapDrawing, sections: DrawnSection[]): Box => {
  const boxes = sections.flatMap(({ id, rows }) =>
    placements[id] ? [placeSection(id, rows, placements[id]).box] : [],
  );
  if (stage) {
    boxes.push(stageBox(stage));
  }
  return boxAround(boxes.flatMap(cornersOf));
};

export const changedStage = (drawing: MapDrawing, part: Partial<Stage>): MapDrawing =>
  drawing.stage ? { ...drawing, stage: { ...drawing.stage, ...part } } : drawing;

/** Puts a section, or the stage, somewhere else. What is not given stays exactly where it was. */
export const moved = (drawing: MapDrawing, part: string, to: Partial<Point>): MapDrawing => {
  const at = {
    ...(to.x !== undefined && { x: snapped(to.x) }),
    ...(to.y !== undefined && { y: snapped(to.y) }),
  };
  return part === STAGE
    ? changedStage(drawing, at)
    : withPlacement(drawing, part, (placement) => ({ ...placement, ...at }));
};

/** Around its own middle, though a placement is kept by the middle of the front row. */
export const turned = (
  drawing: MapDrawing,
  { id, rows }: DrawnSection,
  angle: number,
): MapDrawing => {
  return withPlacement(drawing, id, (before) => {
    const after = { ...before, rotation: upright(angle) };
    const [from, to] = [centreOf(rows, before), centreOf(rows, after)];
    return {
      ...after,
      x: round(onMap(before.x + from.x - to.x)),
      y: round(onMap(before.y + from.y - to.y)),
    };
  });
};

/** More than -180 and at most 180. */
export const upright = (angle: number) => angle - 360 * Math.ceil((angle - 180) / 360);

/** The turn that makes a section with this middle face a point. */
export const turnToward = (middle: Point, point: Point): number =>
  Math.round(degrees(Math.atan2(point.x - middle.x, middle.y - point.y)) / TURN_STEP) * TURN_STEP +
  0;

const widthOf = ({ rows }: DrawnSection, { width }: Placement) =>
  rows.length > 0 ? longestRow(rows) : (width ?? 1);

/** How much of a circle the longest row covers, in degrees. Easier to picture than the radius the API keeps. */
export const bendOf = (section: DrawnSection, placement: Placement): number =>
  placement.curveRadius
    ? Math.round(degrees(widthOf(section, placement) / placement.curveRadius))
    : 0;

/** The API takes no radius below one seat. */
export const maxBend = (section: DrawnSection, placement: Placement): number =>
  Math.min(FULLEST_BEND, Math.floor(degrees(widthOf(section, placement))));

const withBend = (
  section: DrawnSection,
  { curveRadius: _before, ...placement }: Placement,
  bend: number,
): Placement =>
  bend > 0
    ? {
        ...placement,
        curveRadius: Math.min(
          MAP_EDGE,
          Math.max(
            1,
            round(
              widthOf(section, placement) / radians(Math.min(bend, maxBend(section, placement))),
            ),
          ),
        ),
      }
    : placement;

export const bent = (drawing: MapDrawing, section: DrawnSection, bend: number): MapDrawing =>
  withPlacement(drawing, section.id, (placement) => withBend(section, placement, bend));

/** For a standing section, which keeps this bend as far as its new width allows. */
export const resized = (
  drawing: MapDrawing,
  section: DrawnSection,
  size: { width?: number; depth?: number },
  bend: number,
): MapDrawing =>
  withPlacement(drawing, section.id, (placement) =>
    withBend(section, { ...placement, ...size }, bend),
  );

export const toMapBody = ({ stage, placements }: MapDrawing) => {
  return {
    ...(stage && { stage: { ...stage, label: stageName(stage) } }),
    sections: Object.entries(placements).map(([id, placement]) => ({ id, placement })),
  };
};

export const stageName = ({ label }: Stage): string => label.trim() || 'Stage';

interface Shape {
  name: string;
  outline: Point[];
  centre: Point;
  box: Box;
}

const shapeOf = (stage: Stage): Shape => {
  const { left, right, top, bottom } = stageBox(stage);
  const outline =
    stage.shape === STAGE_SHAPE.RECTANGLE
      ? [
          { x: left, y: top },
          { x: right, y: top },
          { x: right, y: bottom },
          { x: left, y: bottom },
        ]
      : Array.from({ length: 72 }, (_, i) => ({
          x: stage.x + (Math.cos(radians(i * 5)) * stage.width) / 2,
          y: stage.y + (Math.sin(radians(i * 5)) * stage.depth) / 2,
        }));
  return { name: stageName(stage), outline, centre: stage, box: boxAround(outline) };
};

/** The names of what lies on top of each other, in pairs. */
export const overlapping = (
  sections: DrawnSection[],
  { stage, placements }: MapDrawing,
): [string, string][] => {
  const shapes: Shape[] = stage ? [shapeOf(stage)] : [];
  for (const { id, name, rows } of sections) {
    if (placements[id]) {
      shapes.push({ name, ...placeSection(id, rows, placements[id]) });
    }
  }
  return shapes.flatMap((shape, i) =>
    shapes
      .slice(i + 1)
      .flatMap((other): [string, string][] =>
        overlap(shape, other) ? [[shape.name, other.name]] : [],
      ),
  );
};

const overlap = (a: Shape, b: Shape): boolean => {
  const common = {
    left: Math.max(a.box.left, b.box.left),
    right: Math.min(a.box.right, b.box.right),
    top: Math.max(a.box.top, b.box.top),
    bottom: Math.min(a.box.bottom, b.box.bottom),
  };
  if (common.right - common.left < TOUCHING || common.bottom - common.top < TOUCHING) {
    return false;
  }
  if (inside(a.outline, b.centre) || inside(b.outline, a.centre)) {
    return true;
  }
  // Only edges where both could be: large blocks have hundreds, and this runs while something is dragged
  const [edges, others] = [edgesIn(a.outline, common), edgesIn(b.outline, common)];
  // Rows that line up meet at corners and along edges, where nothing crosses
  return (
    edges.some(
      (edge) => others.some((other) => cross(edge, other)) || inside(b.outline, middleOf(edge)),
    ) || others.some((other) => inside(a.outline, middleOf(other)))
  );
};

type Edge = readonly [Point, Point];
const edgesOf = (outline: Point[]): Edge[] =>
  outline.map((point, i) => [point, outline[(i + 1) % outline.length]!]);
const edgesIn = (outline: Point[], { left, right, top, bottom }: Box) =>
  edgesOf(outline).filter(
    ([p, q]) =>
      Math.max(p.x, q.x) >= left &&
      Math.min(p.x, q.x) <= right &&
      Math.max(p.y, q.y) >= top &&
      Math.min(p.y, q.y) <= bottom,
  );

/** Which side of an edge a point is on. */
const side = ([p, q]: Edge, point: Point) =>
  (q.x - p.x) * (point.y - p.y) - (q.y - p.y) * (point.x - p.x);
const apart = (one: number, other: number) =>
  (one > TOUCHING && other < -TOUCHING) || (one < -TOUCHING && other > TOUCHING);
const cross = (a: Edge, b: Edge) =>
  apart(side(a, b[0]), side(a, b[1])) && apart(side(b, a[0]), side(b, a[1]));

const middleOf = ([p, q]: Edge): Point => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
const isOn = (edge: Edge, point: Point) => {
  const [p, q] = edge;
  const length = Math.hypot(q.x - p.x, q.y - p.y);
  return (
    Math.abs(side(edge, point)) <= TOUCHING * length &&
    Math.abs(
      Math.hypot(point.x - p.x, point.y - p.y) + Math.hypot(point.x - q.x, point.y - q.y) - length,
    ) <= TOUCHING
  );
};

/** A line from the point to the right leaves the shape an odd number of times. The edge itself is outside. */
const inside = (outline: Point[], point: Point): boolean => {
  const edges = edgesOf(outline);
  const crossed = edges.filter(
    ([p, q]) =>
      p.y > point.y !== q.y > point.y &&
      point.x < p.x + ((point.y - p.y) / (q.y - p.y)) * (q.x - p.x),
  );
  return crossed.length % 2 === 1 && !edges.some((edge) => isOn(edge, point));
};

/** A line along the middle of every row, one unit long per seat, which dashes turn into seats. In the section's own coordinates. */
export const rowsPath = (rows: SeatMapRow[], curveRadius: number | undefined): string => {
  const placement = { x: 0, y: 0, rotation: 0, ...(curveRadius && { curveRadius }) };
  return rows
    .map(({ seats }, row) => {
      const depth = row * ROW_PITCH;
      const [from, middle, to] = [-seats / 2, 0, seats / 2].map((along) => {
        const { x, y } = pointIn(placement, along, depth);
        return `${round(x)} ${round(y)}`;
      });
      if (!curveRadius) {
        return `M${from}L${to}`;
      }
      // In two halves, since an arc cannot say which way it goes past half a circle
      const arc = `A${round(curveRadius + depth)} ${round(curveRadius + depth)} 0 0 0`;
      return `M${from}${arc} ${middle}${arc} ${to}`;
    })
    .join('');
};
