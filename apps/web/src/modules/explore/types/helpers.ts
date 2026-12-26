import type { EVENT_CATEGORY, EventCategory } from '@kataar/shared';
import type { StripDay, StrokeOrigin, TitlePartName } from '@/modules/explore/constants/page';
import type { Filters, Results } from '@/modules/explore/types/explore';

export type AddressParams = Record<string, string | string[] | undefined>;

export interface ActiveFilter {
  key: keyof Filters;
  label: string;
  filtersWithout: Filters;
}

export type FilterLabel = [key: keyof Filters, label: string | null];

export type FoundEvent = Results['events'][number];

export interface DayGroup {
  /** 'YYYY-MM-DD' in India. Null: what runs already. */
  day: string | null;
  /** `day` is a Saturday, and stands for the Sunday after it as well. */
  isWeekend?: true;
  events: FoundEvent[];
  totalCount: number | null;
}

export interface DayTitle {
  /** "26", or null for what runs already. */
  number: string | null;
  name: string;
  /** "December", or what "Today" leaves out: "Thursday, December". */
  detail: string;
}

export interface MonthGroup {
  month: string;
  events: FoundEvent[];
}

export interface StripMonth {
  month: string;
  days: StripDay[];
}

export type TitleFilters = Pick<Filters, 'category' | 'type' | 'city' | 'when'>;

export interface TitlePart {
  part: TitlePartName;
  connector: string;
  text: string;
  /** False for "any day", which is printed in grey. */
  isChosen: boolean;
}

export interface EmptyList {
  filters: Filters;
  city: string | null;
  inCityText: string;
  otherCitiesEventCount: number;
  now: number;
}

export interface NextStep {
  label: string;
  filters: Filters;
}

export interface EmptyResult {
  title: string;
  text: string;
  nextSteps: NextStep[];
  canRemoveFilters?: true;
}

/** What one stroke consists of, on a field 40 high. */
export type StrokePieces = [top: number, height: number][];

export type Shape = (index: number, count: number) => StrokePieces;

export type DrawnCategory = Exclude<EventCategory, typeof EVENT_CATEGORY.OTHER>;

/** When a stroke starts to move, from 0 for the first to 1 for the last. */
export type StartTime = (index: number, count: number) => number;

export interface Drawing {
  shape: Shape;
  growsFrom: StrokeOrigin;
  startTime: StartTime;
  /** Of every stroke before it moves. Left out: they are not there yet. */
  initialHeight?: number;
}

export interface Stroke {
  x: number;
  top: number;
  height: number;
  /** The height of the field that it grows from. */
  originY: number;
  delayMs: number;
  /** How much taller it is before it moves. Left out: it is not there yet. */
  initialScale?: number;
}

/** "₹349" and under it "Sat 2 Jan". */
export interface LineText {
  lead: string;
  /** "From ₹349": what the eye reads off the list has to be said. */
  spokenLead: string;
  detail: string;
}

export interface Tile {
  name: string;
  events: number;
  filters: Filters;
}
