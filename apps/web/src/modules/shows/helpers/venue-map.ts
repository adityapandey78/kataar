import { type Json, MAP_EDGE, type Placement, type Stage, type VenueDetails } from '@kataar/shared';
import {
  boxAround,
  sectionCentre,
  cornersOf,
  placeSection,
  pointInSection,
  ROW_PITCH,
  stageBox,
} from '@/common/helpers/seat-geometry';
import type { SeatMapRow } from '@/common/types/event';
import type { Box, Point } from '@/common/types/helpers';
import { toDegrees, toRadians } from '@/modules/shows/helpers/angle';
import type { DrawnSection, MapDrawing } from '@/modules/shows/types/helpers';

/** What can be chosen besides a section, whose id is a UUID. */
export const STAGE = 'stage';

/** Everything is moved in steps of half a seat, which also lines things up. */
const GRID_STEP = 0.5;
const TURN_STEP_DEGREES = 5;
/** A full circle would hide where a row begins. */
const MAX_BEND_DEGREES = 350;

/** To a hundredth of a seat. Adding 0 turns -0 into 0. */
export const roundPosition = (value: number) => Math.round(value * 100) / 100 + 0;
export const clampToMap = (value: number) => Math.min(MAP_EDGE, Math.max(-MAP_EDGE, value));
const snapToGrid = (value: number) => clampToMap(Math.round(value / GRID_STEP) * GRID_STEP + 0);
export const getLongestRow = (rows: SeatMapRow[]) => Math.max(...rows.map(({ seats }) => seats));

export const toDrawnSections = (sections: Json<VenueDetails>['sections']): DrawnSection[] =>
  sections.map(({ id, name, capacity, rows }) => {
    let seatsBefore = 0;
    return {
      id,
      name,
      capacity,
      rows: rows.map((row) => {
        const firstIndex = seatsBefore;
        seatsBefore += row.seats;
        return { ...row, firstIndex };
      }),
    };
  });

const changePlacement = (
  drawing: MapDrawing,
  id: string,
  change: (placement: Placement) => Placement,
): MapDrawing => {
  const placement = drawing.placements[id];
  return placement
    ? { ...drawing, placements: { ...drawing.placements, [id]: change(placement) } }
    : drawing;
};

export const getDrawingBox = ({ stage, placements }: MapDrawing, sections: DrawnSection[]): Box => {
  const boxes = sections.flatMap(({ id, rows }) =>
    placements[id] ? [placeSection(id, rows, placements[id]).box] : [],
  );
  if (stage) {
    boxes.push(stageBox(stage));
  }
  return boxAround(boxes.flatMap(cornersOf));
};

export const changeStage = (drawing: MapDrawing, part: Partial<Stage>): MapDrawing =>
  drawing.stage ? { ...drawing, stage: { ...drawing.stage, ...part } } : drawing;

/** What is not given stays exactly where it was. */
export const movePart = (drawing: MapDrawing, part: string, to: Partial<Point>): MapDrawing => {
  const position = {
    ...(to.x !== undefined && { x: snapToGrid(to.x) }),
    ...(to.y !== undefined && { y: snapToGrid(to.y) }),
  };
  return part === STAGE
    ? changeStage(drawing, position)
    : changePlacement(drawing, part, (placement) => ({ ...placement, ...position }));
};

/** Around its own middle, though a placement is kept by the middle of the front row. */
export const turnSection = (
  drawing: MapDrawing,
  { id, rows }: DrawnSection,
  angle: number,
): MapDrawing =>
  changePlacement(drawing, id, (before) => {
    const after = { ...before, rotation: normalizeAngle(angle) };
    const [middleBefore, middleAfter] = [sectionCentre(rows, before), sectionCentre(rows, after)];
    return {
      ...after,
      x: roundPosition(clampToMap(before.x + middleBefore.x - middleAfter.x)),
      y: roundPosition(clampToMap(before.y + middleBefore.y - middleAfter.y)),
    };
  });

/** More than -180 and at most 180. */
export const normalizeAngle = (angle: number) => angle - 360 * Math.ceil((angle - 180) / 360);

export const getAngleToward = (middle: Point, point: Point): number => {
  const angle = toDegrees(Math.atan2(point.x - middle.x, middle.y - point.y));
  return Math.round(angle / TURN_STEP_DEGREES) * TURN_STEP_DEGREES + 0;
};

const getSectionWidth = ({ rows }: DrawnSection, { width }: Placement) =>
  rows.length > 0 ? getLongestRow(rows) : (width ?? 1);

/** In degrees, of the circle the longest row covers. */
export const getBend = (section: DrawnSection, placement: Placement): number =>
  placement.curveRadius
    ? Math.round(toDegrees(getSectionWidth(section, placement) / placement.curveRadius))
    : 0;

/** The API takes no radius below one seat. */
export const getMaxBend = (section: DrawnSection, placement: Placement): number =>
  Math.min(MAX_BEND_DEGREES, Math.floor(toDegrees(getSectionWidth(section, placement))));

const setBend = (
  section: DrawnSection,
  { curveRadius: _before, ...placement }: Placement,
  bend: number,
): Placement => {
  if (bend <= 0) {
    return placement;
  }
  const angle = toRadians(Math.min(bend, getMaxBend(section, placement)));
  const radius = roundPosition(getSectionWidth(section, placement) / angle);
  return { ...placement, curveRadius: Math.min(MAP_EDGE, Math.max(1, radius)) };
};

export const bendSection = (drawing: MapDrawing, section: DrawnSection, bend: number): MapDrawing =>
  changePlacement(drawing, section.id, (placement) => setBend(section, placement, bend));

/** For a standing section, which keeps this bend as far as its new width allows. */
export const resizeSection = (
  drawing: MapDrawing,
  section: DrawnSection,
  size: { width?: number; depth?: number },
  bend: number,
): MapDrawing =>
  changePlacement(drawing, section.id, (placement) =>
    setBend(section, { ...placement, ...size }, bend),
  );

export const toMapBody = ({ stage, placements }: MapDrawing) => ({
  ...(stage && { stage: { ...stage, label: getStageName(stage) } }),
  sections: Object.entries(placements).map(([id, placement]) => ({ id, placement })),
});

export const getStageName = ({ label }: Stage): string => label.trim() || 'Stage';

/** A line along the middle of every row, one unit long per seat, which dashes turn into seats. In the section's own coordinates. */
export const drawRowsPath = (rows: SeatMapRow[], curveRadius: number | undefined): string => {
  const placement = { x: 0, y: 0, rotation: 0, ...(curveRadius && { curveRadius }) };
  return rows
    .map(({ seats }, rowIndex) => {
      const depth = rowIndex * ROW_PITCH;
      const [from, middle, to] = [-seats / 2, 0, seats / 2].map((along) => {
        const { x, y } = pointInSection(placement, along, depth);
        return `${roundPosition(x)} ${roundPosition(y)}`;
      });
      if (!curveRadius) {
        return `M${from}L${to}`;
      }
      // In two halves, since an arc cannot say which way it goes past half a circle
      const radius = roundPosition(curveRadius + depth);
      const arc = `A${radius} ${radius} 0 0 0`;
      return `M${from}${arc} ${middle}${arc} ${to}`;
    })
    .join('');
};
