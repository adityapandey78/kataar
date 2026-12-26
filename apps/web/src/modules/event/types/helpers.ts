import type {
  AvailabilityState,
  Json,
  ReportReason,
  RoomAdmission,
  RoomPlace,
  RoomView,
} from '@kataar/shared';
import type {
  EventDetails,
  EventSection,
  SeatMapRow,
  SeriesDates,
  TicketLine,
} from '@/common/types/event';
import type { BatchLine, Camera, PlacedSection, Point, View } from '@/common/types/helpers';
import type { PageState } from '@/modules/event/constants/page-state';
import type { SeatState } from '@/modules/event/constants/seats';
import type { DoorHold } from '@/modules/event/types/services';

export type EventVideo = NonNullable<EventDetails['video']>;

export type Section = EventDetails['sections'][number];

export type SeriesDate = SeriesDates['dates'][number];

export interface DayToChoose {
  /** 'YYYY-MM-DD' at the venue. */
  day: string;
  times: SeriesDate[];
  note: string | null;
}

export interface Selection {
  seats: ReadonlySet<number>;
  quantities: Record<string, number>;
}

export type WithSections = Pick<EventDetails, 'sections'>;

export type Batch = EventDetails['batches'][number];

export interface BatchList {
  ticketTypeId: string;
  ticketType: string;
  /** In the order they sell. */
  lines: BatchLine[];
}

export interface Quote {
  selection: Selection;
  totalMinor: number;
}

export type EntryDetails = Pick<Json<EventDetails>, 'minAge' | 'languages' | 'venue' | 'sections'>;

export interface Report {
  reason: ReportReason;
  details?: string;
  email?: string;
}

export interface SectionLook {
  text: string;
  colour: string;
}

/**
 * Draws the venue with PixiJS. Knows nothing of React, gestures or data: it is given a camera and each seat's state.
 * Moving the camera changes a few numbers and no seat data, which is why 50,000 seats move as easily as 50.
 */
export interface VenueMapScene {
  canvas: HTMLCanvasElement;
  resize(view: View): void;
  setSeats(stateOf: (index: number) => SeatState): void;
  draw(camera: Camera): void;
  destroy(): void;
}

export interface PlacesLeftSources {
  availability: AvailabilityState | null;
  rows: SeatMapRow[] | undefined;
  hasMapFailed: boolean;
  /** Whether live updates arrive; null before the first answer. */
  live: boolean | null;
}

export type HoldableEvent = Pick<EventDetails, 'name' | 'venue'> & {
  sections: Pick<EventDetails['sections'][number], 'id' | 'name'>[];
};

/** So that a buyer who closes the page, or the browser, comes back to the same place. Another account on this device has none. */
export interface StoredPlace extends RoomPlace {
  draw?: string;
}

export interface RoomKnowledge {
  isBuyerKnown: boolean;
  hasJoined: boolean;
  isTurnOver: boolean;
  view: Json<RoomView> | null;
  position: number | null;
  turn: Json<RoomAdmission> | null;
  peoplePerMinute: number | null;
}

export interface CallSample {
  at: number;
  called: number;
}

export interface HeldTickets extends DoorHold {
  lines: TicketLine[];
}

export interface SeenPrice {
  selection: Selection;
  count: number;
  totalMinor: number;
  batchIds: ReadonlySet<string>;
}

export interface EventScreenState {
  pageState: PageState;
  hasWaitingRoom: boolean;
  hasOpening: boolean;
  isClosed: boolean;
  isOpen: boolean;
  canChoose: boolean;
  isAvailabilityKnown: boolean;
  isSoldOut: boolean;
  isNothingLeft: boolean;
  hasReachedPersonLimit: boolean;
}

export interface MapLook {
  camera: Camera;
  view: View;
  isWholeShown: boolean;
}

export interface MapSeats {
  sections: EventSection[];
  placedSections: PlacedSection[];
  isFree?(index: number): boolean;
  isSelected?(index: number): boolean;
  canChoose: boolean;
  canExplain: boolean;
}

export interface Drag {
  from: Point;
  to: Point;
  otherFinger: Point | undefined;
}
