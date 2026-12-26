import { STROKE_ORIGIN, type StrokeOrigin } from '@/modules/explore/constants/page';
import type {
  Drawing,
  DrawnCategory,
  StartTime,
  Stroke,
  StrokePieces,
} from '@/modules/explore/types/helpers';

export const FIELD_HEIGHT = 40;
export const STROKE_WIDTH = 3;
export const STROKE_COUNT = { phone: 56, wide: 130 };
const STROKE_SPACING = 6;
/** From the first stroke's start to the last one's. Each takes 480 ms, so all of them stand within a second. */
const START_SPREAD_MS = 420;

export const getDrawingWidth = (strokeCount: number): number =>
  strokeCount * STROKE_SPACING - (STROKE_SPACING - STROKE_WIDTH);

// No drawing ends in the middle of its pattern, on a phone or on a wide screen: 56 strokes are 2 times 28, or 7 frames of 8

const patternLength = (count: number) => (count === STROKE_COUNT.phone ? 28 : 26);
const frameLength = (count: number) => (count === STROKE_COUNT.phone ? 8 : 10);

const standing = (height: number): StrokePieces => [[FIELD_HEIGHT - height, height]];
const speechHeight = (index: number) => 6 + Math.abs(Math.sin(index * 1.7) * 13);
/** From -1 for the first stroke to 1 for the last. */
const fromMiddle = (index: number, count: number) => (2 * index) / (count - 1) - 1;
/** 1 in the middle, 0 at both ends. */
const arch = (index: number, count: number) => 1 - fromMiddle(index, count) ** 2;

const fromLeftToRight: StartTime = (index, count) => index / (count - 1);
const fromMiddleOutwards: StartTime = (index, count) => Math.abs(fromMiddle(index, count));
const inGroupsOf =
  (size: number): StartTime =>
  (index, count) =>
    Math.floor(index / size) / Math.floor((count - 1) / size);

const BUILDING_HEIGHTS = [12, 22, 16, 36, 20, 28, 14, 40, 18, 26];
const STEAM: StrokePieces[number] = [3, 11];

const DRAWINGS: Readonly<Record<DrawnCategory, Drawing>> = {
  music: {
    growsFrom: STROKE_ORIGIN.MIDDLE,
    startTime: fromLeftToRight,
    shape: (index) => {
      const height = 7 + 33 * Math.abs(Math.sin(index * 0.9) * Math.cos(index * 0.31));
      return [[(FIELD_HEIGHT - height) / 2, height]];
    },
  },
  nightlife: {
    growsFrom: STROKE_ORIGIN.FLOOR,
    startTime: inGroupsOf(4),
    shape: (index) => standing(BUILDING_HEIGHTS[Math.floor(index / 4) % 10]!),
  },
  comedy: {
    growsFrom: STROKE_ORIGIN.FLOOR,
    startTime: fromLeftToRight,
    shape: (index, count) => [[3 + 7 * arch(index, count), 4 + 26 * arch(index, count)]],
  },
  theatre: {
    growsFrom: STROKE_ORIGIN.CEILING,
    startTime: fromMiddleOutwards,
    initialHeight: FIELD_HEIGHT,
    shape: (index, count) => [[0, 7 + 33 * fromMiddleOutwards(index, count) ** 1.6]],
  },
  dance: {
    growsFrom: STROKE_ORIGIN.MIDDLE,
    startTime: fromLeftToRight,
    shape: (index) => [[13 + 13 * Math.sin(index * 0.31), 14]],
  },
  festival: {
    growsFrom: STROKE_ORIGIN.CEILING,
    startTime: fromLeftToRight,
    shape: (index) => {
      const alongGarland = (index % 10) / 9;
      const isFlag = index % 2 === 0;
      return [[56 * alongGarland * (1 - alongGarland), isFlag ? 19 : 7]];
    },
  },
  sports: {
    growsFrom: STROKE_ORIGIN.FLOOR,
    startTime: fromLeftToRight,
    initialHeight: 9,
    shape: (index) => standing(9 + 31 * Math.exp(-((((index % 40) - 26) / 4.5) ** 2))),
  },
  outdoors: {
    growsFrom: STROKE_ORIGIN.FLOOR,
    startTime: fromLeftToRight,
    shape: (index) => {
      const mountains = 17 * (1 - Math.abs(Math.sin(index * 0.105 + 1.05)));
      const hills = 13 * (1 - Math.abs(Math.sin(index * 0.23 + 0.35)));
      const rocks = 5 * (1 - Math.abs(Math.sin(index * 0.61)));
      return standing(5 + mountains + hills + rocks);
    },
  },
  workshop: {
    growsFrom: STROKE_ORIGIN.EDGE,
    startTime: fromLeftToRight,
    shape: (index) => (Math.floor(index / 2) % 2 ? [[0, 27]] : [[13, 27]]),
  },
  food: {
    growsFrom: STROKE_ORIGIN.FLOOR,
    startTime: fromLeftToRight,
    shape: (index, count) => {
      const length = patternLength(count);
      const place = index % length;
      const fromBowlMiddle = (place - (length - 1) / 2) / (length * 0.36);
      const isInBowl = Math.abs(fromBowlMiddle) < 1;
      const bowl: StrokePieces = isInBowl
        ? [[20, Math.max(3, 20 * Math.sqrt(1 - fromBowlMiddle * fromBowlMiddle))]]
        : [[37, 3]];
      const hasSteam = [-1, 0, 1].some(
        (side) => place === Math.round(length / 2 + side * length * 0.13),
      );
      return hasSteam ? [...bowl, STEAM] : bowl;
    },
  },
  talk: {
    growsFrom: STROKE_ORIGIN.EDGE,
    startTime: fromLeftToRight,
    shape: (index, count) => {
      const alongTurn = (index % patternLength(count)) / patternLength(count);
      if (alongTurn < 0.45) {
        return [[0, speechHeight(index)]];
      }
      return alongTurn > 0.52 ? standing(speechHeight(index)) : [[18, 4]];
    },
  },
  exhibition: {
    growsFrom: STROKE_ORIGIN.MIDDLE,
    startTime: (index, count) => inGroupsOf(frameLength(count))(index, count),
    shape: (index, count) => {
      const place = index % frameLength(count);
      const rightSide = frameLength(count) - 3;
      if (place === 0 || place === rightSide) {
        return [[2, 36]];
      }
      const topAndBottom: StrokePieces = [
        [2, 3],
        [35, 3],
      ];
      return place < rightSide ? topAndBottom : [];
    },
  },
};

export const buildStrokes = (category: DrawnCategory, count: number): Stroke[] => {
  const { shape, growsFrom, startTime, initialHeight } = DRAWINGS[category];
  return Array.from({ length: count }, (_, index) =>
    shape(index, count).map((piece): Stroke => {
      const [top, height] = piece;
      return {
        x: index * STROKE_SPACING,
        top: roundDown(top),
        height: roundDown(height),
        originY: findOriginY(growsFrom, top, height),
        delayMs: Math.round(START_SPREAD_MS * (piece === STEAM ? 1 : startTime(index, count))),
        ...(initialHeight !== undefined && {
          initialScale: roundDown(initialHeight / height, 1000),
        }),
      };
    }),
  ).flat();
};

const roundDown = (value: number, stepsPerUnit = 10) =>
  Math.floor(value * stepsPerUnit) / stepsPerUnit;

const findOriginY = (growsFrom: StrokeOrigin, top: number, height: number): number => {
  switch (growsFrom) {
    case STROKE_ORIGIN.FLOOR:
      return FIELD_HEIGHT;
    case STROKE_ORIGIN.MIDDLE:
      return FIELD_HEIGHT / 2;
    case STROKE_ORIGIN.CEILING:
      return 0;
    case STROKE_ORIGIN.EDGE:
      if (top === 0) {
        return 0;
      }
      return top + height > FIELD_HEIGHT - 1 ? FIELD_HEIGHT : FIELD_HEIGHT / 2;
  }
};
