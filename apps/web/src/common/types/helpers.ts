import type { Coordinates, Json, SaleBatch } from '@kataar/shared';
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

export interface Limits {
  min?: string;
  max?: string;
}

/**
 * A slip of paper that says what became of something a person did. It only repeats what the page shows or says too, so whoever misses it
 * loses nothing. A typing mistake is said at its field and not here.
 */
export interface Toast {
  id: number;
  /** Counts how often this slip was written on: each time its clock starts again and it is read out again. */
  turn: number;
  tone: ToastTone;
  /** Left out: a nod when it worked, "our fault" when it did not. */
  mark?: Mark;
  /** Its time is over, and only its stub is left. For failed ones, so that nobody misses one by looking away. */
  away?: boolean;
  /** The result first, the name last: only the end is cut when it is long. */
  words: string;
  /** For those who hear it: whole sentences, and the whole name. */
  spoken?: string;
  /** One way on at most: an address, or something to do. */
  way?: { words: string; go: string | ((slip: Toast) => unknown) };
  /** What `withdraw` finds it by, once it is no longer true. */
  about?: object;
  /** When it first left a page with them. Without it, it would come along to every page for ever. */
  since?: number;
}

export type Message = Omit<Toast, 'id' | 'turn' | 'tone' | 'away'>;

export interface Undo {
  /** Other than "Undo", where the page has a button of that name already. */
  words?: string;
  /** "Changing it back" */
  meanwhile: string;
  /** Puts back exactly what was there, and says what is true now. */
  run(): Promise<Message>;
  /** What is true now when it was not possible. */
  refused(error: unknown): Message;
}

export interface Palette {
  ground: string;
  a: string;
  b: string;
  paper: string;
  dark: string;
}

export type Said = string | Message;

/** Only what the person waited for has a sound. A refund or a cancellation never does. */
export type Done = string | (Message & { sound?: Sound });

/** What is said about something a person asked for, whichever way it goes. */
export interface Says<Answer = unknown> {
  /** What is true now. */
  done: Done | ((answer: Answer) => Done);
  /** What is still true. Why it was refused is said on the page. */
  failed: Said | ((refusal: ApiError) => Said);
  /** No answer came, so neither may be said. */
  unsure?: Message & {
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

export type Told = Pick<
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

export interface Times {
  startsAt: string;
  endsAt: string | null;
}

export type Listed = Times & {
  venue: { timezone: string };
  series: { dates: number; times: number } | null;
};

export interface Option {
  value: string;
  label: string;
  note?: string;
  /** Only where the choices stand as tiles. */
  Icon?: Icon;
}

export type Checked = Pick<
  HTMLInputElement,
  'type' | 'value' | 'title' | 'minLength' | 'validationMessage' | 'validity'
>;

export interface Room {
  /** The height the list would like to have. */
  need: number;
  window: number;
  /** How much further down the page goes. */
  canScroll: number;
}

export type Size = Record<'width' | 'height', number>;

export interface VisitFact {
  term: string;
  /** In a word, before the sentence that says what it means. */
  name?: string;
  words: string;
}

export interface VisitWordsTimes {
  startsAt: string;
  endsAt: string | null;
}

/** A pass begins with the first of its dates and ends with the last, so its times say nothing about any of them. */
export interface Passable {
  isPass: boolean;
}

/** An event as somebody's own calendar has it. */
export interface CalendarEntry {
  id: string;
  name: string;
  startsAt: string;
  /** Null: nobody has said. */
  endsAt: string | null;
  /** Filled in by a form. The event's page shows it, because it helps to plan. In a calendar it would stand beside other plans as a fact. */
  endIsGuess: boolean;
  venue: string;
  address: string | null;
  city: string | null;
  /** The event's page. */
  url: string;
}

/** Also an organizer's, at their own price. */
export type Batch = Omit<Json<SaleBatch>, 'bookingFeeMinor'>;

export interface BatchLine {
  id: string;
  name: string;
  price: string;
  /** What to know of it now. */
  state: string;
  is: BatchPhase;
}

export interface Around {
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

/** What part of the map is showing: the map point in the middle of the view, and how many pixels a seat takes. */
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

export interface Strokes {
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
