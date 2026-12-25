import type {
  AvailabilityState,
  Json,
  ReportReason,
  RoomAdmission,
  RoomPlace,
  RoomView,
} from '@kataar/shared';
import type { EventDetails, SeatMapRow, SeriesDates, TicketLine } from '@/common/types/event';
import type { BatchLine, Camera, View } from '@/common/types/helpers';
import type { SeatState } from '@/modules/event/constants/seats';
import type { DoorHold } from '@/modules/event/types/services';

export type Shown = NonNullable<EventDetails['video']>;

export type Section = EventDetails['sections'][number];

export type SeriesDate = SeriesDates['dates'][number];

export interface DayToChoose {
  /** 'YYYY-MM-DD' at the venue. */
  day: string;
  times: SeriesDate[];
  /** What to know of the day before one presses it. */
  says: string | null;
}

/** What a buyer has picked: seats by index, and places per standing section. */
export interface Selection {
  seats: ReadonlySet<number>;
  quantities: Record<string, number>;
}

export type Sections = Pick<EventDetails, 'sections'>;

export type Batch = EventDetails['batches'][number];

export interface BatchList {
  ticketTypeId: string;
  ticketType: string;
  /** In the order they sell. */
  lines: BatchLine[];
}

/** What the API said that exactly these places cost, when that was more than what stood on the page. */
export interface Quote {
  selection: Selection;
  totalMinor: number;
}

export type Known = Pick<Json<EventDetails>, 'minAge' | 'languages' | 'venue' | 'sections'>;

/** What the API is sent. */
export interface Report {
  reason: ReportReason;
  details?: string;
  email?: string;
}

// Draws the venue with PixiJS. Knows nothing of React, gestures or data: it is given a camera and each seat's state.
// Moving the camera changes a few numbers and no seat data, which is why 50,000 seats move as easily as 50.

/** How a section is shown: its name, and the colour of its free seats. */
export interface SectionLook {
  text: string;
  colour: string;
}

export interface VenueMapScene {
  canvas: HTMLCanvasElement;
  resize(view: View): void;
  setSeats(stateOf: (index: number) => SeatState): void;
  draw(camera: Camera): void;
  destroy(): void;
}

export interface PlacesLeftKnown {
  availability: AvailabilityState | null;
  /** The section's own, once the seat map is here. */
  rows: SeatMapRow[] | undefined;
  mapFailed: boolean;
  /** Whether live updates arrive; null before the first answer. */
  live: boolean | null;
}

export type About = Pick<EventDetails, 'name' | 'venue'> & {
  sections: Pick<EventDetails['sections'][number], 'id' | 'name'>[];
};

// So that a buyer who closes the page, or the browser, comes back to the same place. Another account on this device has none.

export interface KeptPlace extends RoomPlace {
  /** The commitment of the draw it is for, once known. Another one means that the queue was started anew. */
  draw?: string;
}

/** What the page knows about the buyer and the room. */
export interface RoomKnown {
  /** Whether the session and this device have been asked for a place. */
  asked: boolean;
  joined: boolean;
  /** They were let in once, and their time ended or they bought. */
  turnOver: boolean;
  /** The last answer of the gate. */
  view: Json<RoomView> | null;
  /** Worked out from the draw. */
  position: number | null;
  turn: Json<RoomAdmission> | null;
  /** People called a minute. */
  pace: number | null;
}

export interface Sample {
  at: number;
  called: number;
}

/** What is held for whoever stands at the door. */
export interface Held extends DoorHold {
  lines: TicketLine[];
}
