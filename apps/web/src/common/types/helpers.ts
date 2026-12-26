import type { Coordinates, Json, Level, SaleBatch } from '@kataar/shared';
import type { Icon } from '@/common/components/icons';
import type { BatchPhase, ToastTone } from '@/common/constants/progress';
import type { Sound } from '@/common/constants/sounds';
import type { ApiError } from '@/common/services/api';
import type { Mark } from '@/common/types/components';
import type { Placement, SeatMapRow } from '@/common/types/event';
import type { MyTicket, Order, Show } from '@/common/types/services';

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface FoundSeat {
  index: number;
  row: string;
  number: number;
}

export interface PlacedSection {
  id: string;
  placement: Placement;
  rows: SeatMapRow[];
  outline: Point[];
  centre: Point;
  box: Box;
}

/** Whole days, both included. */
export interface DayRange {
  from: string;
  to: string;
}

export type QueryValues = Record<string, string | number | false | null | undefined>;

export interface Limits {
  min?: string;
  max?: string;
}

/** It only repeats what the page shows or says too, so whoever misses it loses nothing. A typing mistake is said at its field and not here. */
export interface Toast {
  id: number;
  /** Counts how often this slip was written on: each time its clock starts again and it is read out again. */
  revision: number;
  tone: ToastTone;
  /** Left out: a nod when it worked, "our fault" when it did not. */
  icon?: Mark;
  isCollapsed?: boolean;
  /** The result first, the name last: only the end is cut when it is long. */
  text: string;
  /** For those who hear it: whole sentences, and the whole name. */
  screenReaderText?: string;
  action?: { label: string; target: string | ((slip: Toast) => unknown) };
  operation?: object;
  /** When it first left a page with them. Without it, it would come along to every page for ever. */
  leftPageAt?: number;
}

export type ToastContent = Omit<Toast, 'id' | 'revision' | 'tone' | 'isCollapsed'>;

export interface Undo {
  label?: string;
  progressText: string;
  /** Puts back exactly what was there, and says what is true now. */
  undo(): Promise<ToastContent>;
  /** Offered when it was not undone. */
  whereToLook?: ToastContent['action'];
  /** Only to say more than that it was not undone, and why. */
  failure?(error: unknown): ToastContent;
}

export interface Palette {
  ground: string;
  a: string;
  b: string;
  paper: string;
  dark: string;
}

type FailureText = string | ToastContent;

/** Only what the person waited for has a sound. A refund or a cancellation never does. */
export type SuccessText = string | (ToastContent & { sound?: Sound });

export interface ActionMessages<Answer = unknown> {
  success: SuccessText | ((answer: Answer) => SuccessText);
  /** Why it was refused is said on the page. */
  failure: FailureText | ((refusal: ApiError) => FailureText);
  /** No answer came, so neither may be said. */
  unknownOutcome?: ToastContent & {
    /** On the page: whether asking again is safe, and where to look. */
    reason: string;
  };
}

export interface EventDate {
  weekday: string;
  day: string;
  month: string;
  year: string;
  /** "7:30 pm", and "12 noon", which nobody takes for midnight. */
  time: string;
}

export type ShowTimes = Pick<
  Show,
  | 'status'
  | 'cancelledAt'
  | 'startsAt'
  | 'endsAt'
  | 'salesOpenAt'
  | 'salesEndAt'
  | 'capacity'
  | 'held'
  | 'available'
>;

export interface EventPeriod {
  startsAt: string;
  endsAt: string | null;
}

export type EventWithSeries = EventPeriod & {
  venue: { timezone: string };
  series: { dates: number; times: number } | null;
};

export interface Option {
  value: string;
  label: string;
  note?: string;
  Icon?: Icon;
}

export type CheckedInput = Pick<
  HTMLInputElement,
  'type' | 'value' | 'title' | 'minLength' | 'validationMessage' | 'validity'
>;

export interface ListSpace {
  neededHeight: number;
  windowHeight: number;
  scrollableHeight: number;
}

export type Size = Record<'width' | 'height', number>;

export interface VisitFact {
  term: string;
  name?: string;
  text: string;
}

export type PossibleFact = Omit<VisitFact, 'text'> & { text: string | null };

/** A pass begins with the first of its dates and ends with the last, so its times say nothing about any of them. */
export interface MaybePass {
  isPass: boolean;
}

export type OutingInfo = EventPeriod &
  MaybePass & {
    level: Level | null;
    minAge: number | null;
    venue: { timezone: string };
  };

export interface CalendarEntry {
  id: string;
  name: string;
  startsAt: string;
  /** Null: nobody has said. */
  endsAt: string | null;
  /** In a calendar a guess would stand beside other plans as a fact. */
  endIsGuess: boolean;
  venue: string;
  address: string | null;
  city: string | null;
  url: string;
}

export type Batch = Omit<Json<SaleBatch>, 'bookingFeeMinor'>;

export interface BatchLine {
  id: string;
  name: string;
  price: string;
  state: string;
  phase: BatchPhase;
}

export interface BatchSurroundings {
  currency: string;
  timezone: string;
  salesOpenAt: string | null;
}

export interface Place {
  name: string;
  address: string | null;
  city: string | null;
  coordinates: Coordinates | null;
}

/** The map point in the middle of the view, and pixels per seat. */
export interface Camera {
  x: number;
  y: number;
  scale: number;
}

export interface View {
  width: number;
  height: number;
}

export interface Places {
  capacity: number;
  sold: number;
  held: number;
}

export interface StrokeCounts {
  sold: number;
  held: number;
  free: number;
}

/** Sold for money that Kataar never saw, or for nothing. */
export type CancellableOrder = Pick<
  Order,
  'id' | 'reference' | 'tickets' | 'totalMinor' | 'currency'
>;

export interface MyShow {
  store: MyTicket['store'];
  event: MyTicket['event'];
  tickets: MyTicket[];
}
