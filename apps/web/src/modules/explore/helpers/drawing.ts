import type { EventCategory } from '@kataar/shared';

// The queue takes the shape of what it is for. Each function says which pieces, [top, height] on a field 40 high, stroke `i` of `n` has.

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
export type DrawnCategory = Exclude<EventCategory, 'other'>;

const SHAPES: Readonly<Record<DrawnCategory, Shape>> = {
  /** A sound level */
  music: (i) => {
    const height = 7 + 33 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.31));
    return [[(FIELD - height) / 2, height]];
  },
  /** A skyline */
  nightlife: (i) => standing([12, 22, 16, 36, 20, 28, 14, 40, 18, 26][Math.floor(i / 4) % 10]!),
  /** A grin */
  comedy: (i, n) => [[3 + 7 * arch(i, n), 4 + 26 * arch(i, n)]],
  /** An open curtain */
  theatre: (i, n) => [[0, 7 + 33 * Math.abs((2 * i) / (n - 1) - 1) ** 1.6]],
  /** A wave of steps */
  dance: (i) => [[13 + 13 * Math.sin(i * 0.31), 14]],
  /** A garland with flags */
  festival: (i) => {
    const along = (i % 10) / 9;
    return [[56 * along * (1 - along), i % 2 ? 7 : 19]];
  },
  /** A wave going through the stands */
  sports: (i) => standing(9 + 31 * Math.exp(-((((i % 40) - 26) / 4.5) ** 2))),
  /** A ridge */
  outdoors: (i) => standing(5 + 17 * (1 - Math.abs(Math.sin(i * 0.105 + 1.05))) + 13 * (1 - Math.abs(Math.sin(i * 0.23 + 0.35))) + 5 * (1 - Math.abs(Math.sin(i * 0.61)))),
  /** A weave */
  workshop: (i) => (Math.floor(i / 2) % 2 ? [[0, 27]] : [[13, 27]]),
  /** A bowl with steam */
  food: (i, n) => {
    const along = i % pace(n);
    const across = (along - (pace(n) - 1) / 2) / (pace(n) * 0.36);
    const bowl: Pieces = Math.abs(across) < 1 ? [[20, Math.max(3, 20 * Math.sqrt(1 - across * across))]] : [[37, 3]];
    const steams = [-1, 0, 1].some((side) => along === Math.round(pace(n) / 2 + side * pace(n) * 0.13));
    return steams ? [[3, 11], ...bowl] : bowl;
  },
  /** Two people who talk in turn */
  talk: (i, n) => {
    const along = (i % pace(n)) / pace(n);
    if (along < 0.45) return [[0, chatter(i)]];
    return along > 0.52 ? standing(chatter(i)) : [[18, 4]];
  },
  /** Frames on a wall */
  exhibition: (i) => {
    const along = i % 10;
    if (along === 0 || along === 7) return [[2, 36]];
    return along < 7 ? [[2, 3], [35, 3]] : [];
  },
};

const APART = 6;
export const STROKE = 3;
export const widthOf = (strokes: number): number => strokes * APART - STROKE;

/** One path for all strokes. */
export function drawingOf(category: DrawnCategory, strokes: number): string {
  const shape = SHAPES[category];
  return Array.from({ length: strokes }, (_, i) => shape(i, strokes).map(([top, height]) => `M${i * APART} ${top.toFixed(1)}h${STROKE}v${height.toFixed(1)}h-${STROKE}z`).join('')).join('');
}
