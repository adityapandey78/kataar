import { EVENT_CATEGORY, type EventCategory } from '@kataar/shared';
import { STROKE_FOOT, type StrokeFoot } from '@/modules/explore/constants/page';

// The queue takes the shape of what it is for, and moves into it the way that thing does. A shape says which pieces, [top, height] on a field
// 40 high, stroke `i` of `n` has.

type Pieces = [top: number, height: number][];
type Shape = (i: number, n: number) => Pieces;

export const FIELD = 40;
const standing = (height: number): Pieces => [[FIELD - height, height]];
export const STROKES = { phone: 56, wide: 130 };
/** So that no drawing ends in the middle of its pattern: 2 times 28, or 5 times 26. */
const pace = (n: number) => (n === STROKES.phone ? 28 : 26);
const chatter = (i: number) => 6 + Math.abs(Math.sin(i * 1.7) * 13);
/** 1 in the middle, 0 at both ends. */
const arch = (i: number, n: number) => 1 - ((2 * i) / (n - 1) - 1) ** 2;

/** "Other" has no shape. */
export type DrawnCategory = Exclude<EventCategory, typeof EVENT_CATEGORY.OTHER>;

/** From which height of the field a stroke grows. */
type Foot = StrokeFoot;
/** When a stroke comes, from 0 for the first to 1 for the last. */
type Turn = (i: number, n: number) => number;

interface Drawing {
  shape: Shape;
  foot: Foot;
  turn: Turn;
  /** How high all strokes stand before it starts. Without it they are not there yet. */
  before?: number;
}

const across: Turn = (i, n) => i / (n - 1);
const inGroupsOf =
  (size: number): Turn =>
  (i, n) =>
    Math.floor(i / size) / Math.floor((n - 1) / size);
const fromTheMiddle: Turn = (i, n) => Math.abs((2 * i) / (n - 1) - 1);
/** A frame on the wall with the gap behind it, so that a phone ends in a whole one as well. */
const frame = (n: number) => (n === STROKES.phone ? 8 : 10);

/** It rises when the bowls are there. */
const STEAM: Pieces[number] = [3, 11];

const DRAWINGS: Readonly<Record<DrawnCategory, Drawing>> = {
  /** A sound level that swells */
  music: {
    foot: STROKE_FOOT.MIDDLE,
    turn: across,
    shape: (i) => {
      const height = 7 + 33 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.31));
      return [[(FIELD - height) / 2, height]];
    },
  },
  /** A skyline, one building after another */
  nightlife: {
    foot: STROKE_FOOT.FLOOR,
    turn: inGroupsOf(4),
    shape: (i) => standing([12, 22, 16, 36, 20, 28, 14, 40, 18, 26][Math.floor(i / 4) % 10]!),
  },
  /** A smile that spreads */
  comedy: {
    foot: STROKE_FOOT.FLOOR,
    turn: across,
    shape: (i, n) => [[3 + 7 * arch(i, n), 4 + 26 * arch(i, n)]],
  },
  /** A closed curtain that opens */
  theatre: {
    foot: STROKE_FOOT.CEILING,
    turn: fromTheMiddle,
    before: FIELD,
    shape: (i, n) => [[0, 7 + 33 * fromTheMiddle(i, n) ** 1.6]],
  },
  /** People who step out into a wave */
  dance: {
    foot: STROKE_FOOT.MIDDLE,
    turn: across,
    shape: (i) => [[13 + 13 * Math.sin(i * 0.31), 14]],
  },
  /** A garland with flags, being hung */
  festival: {
    foot: STROKE_FOOT.CEILING,
    turn: across,
    shape: (i) => {
      const along = (i % 10) / 9;
      return [[56 * along * (1 - along), i % 2 ? 7 : 19]];
    },
  },
  /** A crowd that sits until the wave gets it up */
  sports: {
    foot: STROKE_FOOT.FLOOR,
    turn: across,
    before: 9,
    shape: (i) => standing(9 + 31 * Math.exp(-((((i % 40) - 26) / 4.5) ** 2))),
  },
  /** A ridge, walked along */
  outdoors: {
    foot: STROKE_FOOT.FLOOR,
    turn: across,
    shape: (i) =>
      standing(
        5 +
          17 * (1 - Math.abs(Math.sin(i * 0.105 + 1.05))) +
          13 * (1 - Math.abs(Math.sin(i * 0.23 + 0.35))) +
          5 * (1 - Math.abs(Math.sin(i * 0.61))),
      ),
  },
  /** A weave, its threads from above and below in turn */
  workshop: {
    foot: STROKE_FOOT.EDGE,
    turn: across,
    shape: (i) => (Math.floor(i / 2) % 2 ? [[0, 27]] : [[13, 27]]),
  },
  /** Bowls, and then the steam over them */
  food: {
    foot: STROKE_FOOT.FLOOR,
    turn: across,
    shape: (i, n) => {
      const along = i % pace(n);
      const wide = (along - (pace(n) - 1) / 2) / (pace(n) * 0.36);
      const bowl: Pieces =
        Math.abs(wide) < 1 ? [[20, Math.max(3, 20 * Math.sqrt(1 - wide * wide))]] : [[37, 3]];
      const steams = [-1, 0, 1].some(
        (side) => along === Math.round(pace(n) / 2 + side * pace(n) * 0.13),
      );
      return steams ? [...bowl, STEAM] : bowl;
    },
  },
  /** Two people who talk in turn */
  talk: {
    foot: STROKE_FOOT.EDGE,
    turn: across,
    shape: (i, n) => {
      const along = (i % pace(n)) / pace(n);
      if (along < 0.45) {
        return [[0, chatter(i)]];
      }
      return along > 0.52 ? standing(chatter(i)) : [[18, 4]];
    },
  },
  /** Frames on a wall, one after another */
  exhibition: {
    foot: STROKE_FOOT.MIDDLE,
    turn: (i, n) => inGroupsOf(frame(n))(i, n),
    shape: (i, n) => {
      const along = i % frame(n);
      const side = frame(n) - 3;
      if (along === 0 || along === side) {
        return [[2, 36]];
      }
      return along < side
        ? [
            [2, 3],
            [35, 3],
          ]
        : [];
    },
  },
};

const APART = 6;
export const STROKE = 3;
export const widthOf = (strokes: number): number => strokes * APART - STROKE;

/** From the first stroke's start to the last one's, in ms. Each takes 480 ms, so all of them stand within a second. */
const SPREAD = 420;

export interface Stroke {
  x: number;
  top: number;
  height: number;
  /** Where on the field it grows from. */
  origin: number;
  delay: number;
  /** How much taller it is before it starts. Without it, it is not there yet. */
  from?: number;
}

export const strokesOf = (category: DrawnCategory, count: number): Stroke[] => {
  const { shape, foot, turn, before } = DRAWINGS[category];
  return Array.from({ length: count }, (_, i) =>
    shape(i, count).map((piece): Stroke => {
      const [top, height] = piece;
      return {
        x: i * APART,
        top: round(top),
        height: round(height),
        origin: originOf(foot, top, height),
        delay: Math.round(SPREAD * (piece === STEAM ? 1 : turn(i, count))),
        ...(before !== undefined && { from: round(before / height, 1000) }),
      };
    }),
  ).flat();
};

const round = (value: number, steps = 10) => Math.floor(value * steps) / steps;

const originOf = (foot: Foot, top: number, height: number): number => {
  switch (foot) {
    case STROKE_FOOT.FLOOR:
      return FIELD;
    case STROKE_FOOT.MIDDLE:
      return FIELD / 2;
    case STROKE_FOOT.CEILING:
      return 0;
    case STROKE_FOOT.EDGE:
      if (top === 0) {
        return 0;
      }
      return top + height > FIELD - 1 ? FIELD : FIELD / 2;
  }
};
