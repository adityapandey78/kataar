import type { EVENT_CATEGORY, EventCategory } from '@kataar/shared';
import type { StripDay, StrokeFoot, TitlePartName } from '@/modules/explore/constants/page';
import type { Filters, Results } from '@/modules/explore/types/explore';

export type Asked = Record<string, string | string[] | undefined>;

export interface SetFilter {
  key: keyof Filters;
  name: string;
  /** The filters with this one taken off. */
  without: Filters;
}

export type Named = [keyof Filters, string | null];

export type FoundEvent = Results['events'][number];

export interface DayGroup {
  /** 'YYYY-MM-DD' in India. Null: what runs already. */
  day: string | null;
  /** `day` is a Saturday, and stands for the Sunday after it as well. */
  isWeekend?: true;
  events: FoundEvent[];
  /** How many there are that day, when these are not all of them. */
  all: number | null;
}

export interface DayTitle {
  /** "26", or nothing for what runs already. */
  number: string | null;
  /** "Today", "Saturday" or "On now". */
  name: string;
  /** "December", or what "Today" leaves out: "Thursday, December". */
  more: string;
}

export interface MonthGroup {
  month: string;
  events: FoundEvent[];
}

export interface Strip {
  month: string;
  days: StripDay[];
}

export interface TitlePart {
  part: TitlePartName;
  /** What joins it to the part before. It is no part of the word that can be pressed. */
  before: string;
  words: string;
  /** False: nothing was chosen, and it says so in grey. */
  set: boolean;
}

// The queue takes the shape of what it is for, and moves into it the way that thing does. A shape says which pieces, [top, height] on a field
// 40 high, stroke `i` of `n` has.

export type Pieces = [top: number, height: number][];

export type Shape = (i: number, n: number) => Pieces;

/** "Other" has no shape. */
export type DrawnCategory = Exclude<EventCategory, typeof EVENT_CATEGORY.OTHER>;

/** When a stroke comes, from 0 for the first to 1 for the last. */
export type Turn = (i: number, n: number) => number;

export interface Drawing {
  shape: Shape;
  foot: StrokeFoot;
  turn: Turn;
  /** How high all strokes stand before it starts. Without it they are not there yet. */
  before?: number;
}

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

export interface WayOut {
  label: string;
  next: Filters;
}

export interface Nothing {
  title: string;
  text: string;
  ways: WayOut[];
  /** Several things stand in the way, and each can be taken off by itself. */
  pickOne?: true;
}
