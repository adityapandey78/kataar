import { type Stage, STAGE_SHAPE } from '@kataar/shared';
import { boxAround, placeSection, stageBox } from '@/common/helpers/seat-geometry';
import type { Box, Point } from '@/common/types/helpers';
import { toRadians } from '@/modules/shows/helpers/angle';
import { getStageName } from '@/modules/shows/helpers/venue-map';
import type { DrawnSection, MapDrawing, MapEdge, MapShape } from '@/modules/shows/types/helpers';

/** Smaller crossings come from rounding: blocks that touch do not overlap. */
const ROUNDING_ERROR = 1e-6;
/** A round stage is checked as a shape of 72 corners. */
const DEGREES_PER_CORNER = 5;

export const findOverlaps = (
  sections: DrawnSection[],
  { stage, placements }: MapDrawing,
): [string, string][] => {
  const shapes: MapShape[] = stage ? [toStageShape(stage)] : [];
  for (const { id, name, rows } of sections) {
    if (placements[id]) {
      shapes.push({ name, ...placeSection(id, rows, placements[id]) });
    }
  }
  return shapes.flatMap((shape, index) =>
    shapes
      .slice(index + 1)
      .filter((other) => doOverlap(shape, other))
      .map((other): [string, string] => [shape.name, other.name]),
  );
};

const toStageShape = (stage: Stage): MapShape => {
  const outline =
    stage.shape === STAGE_SHAPE.RECTANGLE ? getRectangleOutline(stage) : getEllipseOutline(stage);
  return { name: getStageName(stage), outline, centre: stage, box: boxAround(outline) };
};

const getRectangleOutline = (stage: Stage): Point[] => {
  const { left, right, top, bottom } = stageBox(stage);
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ];
};

const getEllipseOutline = ({ x, y, width, depth }: Stage): Point[] =>
  Array.from({ length: 360 / DEGREES_PER_CORNER }, (_, corner) => {
    const angle = toRadians(corner * DEGREES_PER_CORNER);
    return { x: x + (Math.cos(angle) * width) / 2, y: y + (Math.sin(angle) * depth) / 2 };
  });

const doOverlap = (a: MapShape, b: MapShape): boolean => {
  const sharedBox = {
    left: Math.max(a.box.left, b.box.left),
    right: Math.min(a.box.right, b.box.right),
    top: Math.max(a.box.top, b.box.top),
    bottom: Math.min(a.box.bottom, b.box.bottom),
  };
  if (
    sharedBox.right - sharedBox.left < ROUNDING_ERROR ||
    sharedBox.bottom - sharedBox.top < ROUNDING_ERROR
  ) {
    return false;
  }
  if (isInside(a.outline, b.centre) || isInside(b.outline, a.centre)) {
    return true;
  }
  // Only edges where both could be: large blocks have hundreds, and this runs while something is dragged
  const edgesOfA = getEdgesNear(a.outline, sharedBox);
  const edgesOfB = getEdgesNear(b.outline, sharedBox);
  // Rows that line up meet at corners and along edges, where nothing crosses. Then the middle of an edge tells
  return (
    edgesOfA.some(
      (edge) =>
        edgesOfB.some((other) => doCross(edge, other)) || isInside(b.outline, getEdgeMiddle(edge)),
    ) || edgesOfB.some((edge) => isInside(a.outline, getEdgeMiddle(edge)))
  );
};

const getEdges = (outline: Point[]): MapEdge[] =>
  outline.map((point, index) => [point, outline[(index + 1) % outline.length]!]);

const getEdgesNear = (outline: Point[], { left, right, top, bottom }: Box) =>
  getEdges(outline).filter(
    ([start, end]) =>
      Math.max(start.x, end.x) >= left &&
      Math.min(start.x, end.x) <= right &&
      Math.max(start.y, end.y) >= top &&
      Math.min(start.y, end.y) <= bottom,
  );

const getEdgeMiddle = ([start, end]: MapEdge): Point => ({
  x: (start.x + end.x) / 2,
  y: (start.y + end.y) / 2,
});

/** Positive on one side of the edge, negative on the other, and 0 on its line. */
const getSide = ([start, end]: MapEdge, point: Point) =>
  (end.x - start.x) * (point.y - start.y) - (end.y - start.y) * (point.x - start.x);

const areOnDifferentSides = (side: number, other: number) =>
  (side > ROUNDING_ERROR && other < -ROUNDING_ERROR) ||
  (side < -ROUNDING_ERROR && other > ROUNDING_ERROR);

const doCross = (a: MapEdge, b: MapEdge) =>
  areOnDifferentSides(getSide(a, b[0]), getSide(a, b[1])) &&
  areOnDifferentSides(getSide(b, a[0]), getSide(b, a[1]));

const isOnEdge = (edge: MapEdge, point: Point) => {
  const [start, end] = edge;
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const lengthThroughPoint =
    Math.hypot(point.x - start.x, point.y - start.y) + Math.hypot(point.x - end.x, point.y - end.y);
  return (
    Math.abs(getSide(edge, point)) <= ROUNDING_ERROR * length &&
    Math.abs(lengthThroughPoint - length) <= ROUNDING_ERROR
  );
};

/** A line from the point to the right leaves the shape an odd number of times. The edge itself is outside. */
const isInside = (outline: Point[], point: Point): boolean => {
  const edges = getEdges(outline);
  const crossedEdges = edges.filter(
    ([start, end]) =>
      start.y > point.y !== end.y > point.y &&
      point.x < start.x + ((point.y - start.y) / (end.y - start.y)) * (end.x - start.x),
  );
  return crossedEdges.length % 2 === 1 && !edges.some((edge) => isOnEdge(edge, point));
};
