import {
  type Json,
  type Placement,
  type Stage,
  STAGE_SHAPE,
  type VenueDetails,
} from '@kataar/shared';
import { ROW_PITCH } from '@/common/helpers/seat-geometry';
import {
  clampToMap,
  getDrawingBox,
  getLongestRow,
  roundPosition,
} from '@/modules/shows/helpers/venue-map';
import type { DrawnSection, MapDrawing, SectionFootprint } from '@/modules/shows/types/helpers';

/** The space between the sections, in seats. */
const AISLE = 3;
const STAGE_DEPTH = 6;
const MAX_STAGE_ROOM = 60;

export const createStartingMap = (
  {
    stage,
    sections,
  }: Pick<Json<VenueDetails>, 'stage'> & {
    sections: { id: string; placement: Placement | null }[];
  },
  drawnSections: DrawnSection[],
): MapDrawing => {
  const placed = sections.flatMap(({ id, placement }) =>
    placement ? [[id, placement] as const] : [],
  );
  return placed.length > 0
    ? { stage, placements: Object.fromEntries(placed) }
    : arrangeSections(drawnSections);
};

export const arrangeSections = (sections: DrawnSection[]): MapDrawing => {
  const footprints = sections.map(measureSection);
  const widest = Math.max(...footprints.map(({ width }) => width));
  const area = footprints.reduce(
    (sum, { width, depth }) => sum + (width + AISLE) * (depth + AISLE),
    0,
  );
  const lineWidth = Math.max(widest, 1.5 * Math.sqrt(area));
  return {
    stage: createStage(widest),
    placements: placeLines(splitIntoLines(footprints, lineWidth)),
  };
};

const measureSection = ({ id, rows, capacity }: DrawnSection): SectionFootprint => {
  if (rows.length > 0) {
    return {
      id,
      width: getLongestRow(rows) + 1,
      depth: rows.length * ROW_PITCH,
      front: ROW_PITCH / 2,
      size: {},
    };
  }
  // A standing crowd: about two people in the space of three seats, twice as wide as deep
  const depth = Math.max(1, Math.round(Math.sqrt((capacity * 1.5) / 2)));
  const width = depth * 2;
  return { id, width, depth, front: 0, size: { width, depth } };
};

const splitIntoLines = (
  footprints: SectionFootprint[],
  lineWidth: number,
): SectionFootprint[][] => {
  const lines: SectionFootprint[][] = [];
  let usedWidth = Infinity;
  for (const footprint of footprints) {
    if (usedWidth + AISLE + footprint.width > lineWidth) {
      lines.push([]);
      usedWidth = -AISLE;
    }
    lines.at(-1)!.push(footprint);
    usedWidth += AISLE + footprint.width;
  }
  return lines;
};

const placeLines = (lines: SectionFootprint[][]): MapDrawing['placements'] => {
  const placements: MapDrawing['placements'] = {};
  let y = 0;
  for (const line of lines) {
    const lineWidth = line.reduce((sum, { width }) => sum + width, 0) + AISLE * (line.length - 1);
    let x = -lineWidth / 2;
    for (const { id, width, front, size } of line) {
      placements[id] = {
        x: roundPosition(x + width / 2),
        y: roundPosition(y + front),
        rotation: 0,
        ...size,
      };
      x += width + AISLE;
    }
    y += Math.max(...line.map(({ depth }) => depth)) + AISLE;
  }
  return placements;
};

const createStage = (roomWidth: number, top = 0): Stage => ({
  label: 'Stage',
  shape: STAGE_SHAPE.RECTANGLE,
  x: 0,
  y: roundPosition(clampToMap(top - AISLE - STAGE_DEPTH / 2)),
  width: Math.max(4, Math.round(roomWidth * 0.7)),
  depth: STAGE_DEPTH,
});

export const addStage = (drawing: MapDrawing, sections: DrawnSection[]): MapDrawing => {
  const { left, right, top } = getDrawingBox({ ...drawing, stage: null }, sections);
  const stage = createStage(Math.min(MAX_STAGE_ROOM, right - left), top);
  return { ...drawing, stage: { ...stage, x: roundPosition((left + right) / 2) } };
};
