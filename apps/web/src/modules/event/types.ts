import type { Told } from '@/common/components/notice';
import type { PlacedSection } from '@/common/helpers/seat-geometry';
import type { EventDetails, SeatMapRow, Stage, TicketLine } from '@/common/types/event';
import type { DatesOfEvent } from '@/modules/event/components/date-tickets';
import { ROOM_STEP } from '@/modules/event/constants/waiting-room';
import type { BatchList } from '@/modules/event/helpers/batches';
import type { Report } from '@/modules/event/helpers/report';

// The contract between how the event page looks (components) and what it does (pages/event-page.tsx, which owns data,
// session and network). A component keeps only visual state, such as an open sheet.

/** What did not work, and why. */
export interface Problem extends Told {
  /** They have as many tickets as one person can have. Another try would be refused too, so all that is left is the way to their tickets. */
  hasMost?: true;
}

export interface SectionAvailability {
  /** Seats or places left; null while that is not known. */
  left: number | null;
  /** The number is on its way. Not so when live updates or the seat map do not come for now. */
  coming: boolean;
}

export interface OpenSection {
  id: string;
  /** Null until the seat map is here. */
  rows: SeatMapRow[] | null;
  /** By seat index. */
  isFree(index: number): boolean;
  isSelected(index: number): boolean;
}

/** New functions mean new seat states, so they must keep their identity while nothing changed. */
export interface VenueMapData {
  sections: PlacedSection[];
  stage: Stage | null;
  /** By seat index. */
  isFree(index: number): boolean;
  isSelected(index: number): boolean;
}

/** Where the buyer stands with the event's waiting room. */
export type RoomStep =
  /** Not known yet: the session or the room has not answered. */
  | { name: typeof ROOM_STEP.ASKING }
  /** Has not joined, or is signed out. */
  | { name: typeof ROOM_STEP.OUTSIDE; soldOut: boolean }
  /** Joined before the opening. */
  | { name: typeof ROOM_STEP.LOBBY }
  /** Sales have opened, and the draw is a moment away. */
  | { name: typeof ROOM_STEP.DRAWING }
  /** `number` is their position, `ahead` how many are called before them, `minutes` a guess once there is something to guess from. */
  | { name: typeof ROOM_STEP.IN_QUEUE; number: number; ahead: number; minutes: number | null }
  /** It is their turn, and they are being let in. Longer than a moment only when everyone inside is still choosing. */
  | { name: typeof ROOM_STEP.CALLED }
  | { name: typeof ROOM_STEP.INSIDE; until: string }
  /** Their time is up, or they have bought. They may join again, at the end. */
  | { name: typeof ROOM_STEP.OVER }
  /** They keep their place: tickets come back when someone does not pay. */
  | { name: typeof ROOM_STEP.SOLD_OUT; number: number; ahead: number };

export interface BuyerRoom {
  step: RoomStep;
  joining: boolean;
  /** The waiting room does not answer at the moment. Places are kept. */
  reconnecting: boolean;
  onJoin(): void;
}

export interface EventScreenProps {
  storeSlug: string;
  storeName: string;
  event: EventDetails;
  /** Null for an event with one date. */
  dates: DatesOfEvent | null;
  /** For certain. Until it is known, and when it cannot be found out, the page is as for someone signed in: holding seats asks then. */
  signedOut: boolean;
  /** For joining a waiting room, or being ready when sales open. Whoever picks seats is asked when they hold them. */
  signInHref: string;
  /** When sales open; null once they have. */
  opensAt: string | null;
  /** The server's time, a second old at most. */
  now: number;
  /** Null for an event without a waiting room. */
  room: BuyerRoom | null;
  /** 12 hours after its end. `had`: how many tickets they had for it. */
  over: { had: number } | null;
  /** Who is signed in, for whoever is told that we write to them. */
  email: string | null;
  /** Tickets they already have for it, while it is not over. */
  going: { lines: TicketLine[]; href: string } | null;
  /** Whether live updates are arriving right now; null while the first ones are on their way. */
  live: boolean | null;
  /** What each batch costs, for the ticket types that have some. */
  batches: BatchList[];
  availability: Record<string, SectionAvailability>;
  /** Null while loading, and for a venue without a map. `event.hasMap` tells which. */
  map: VenueMapData | null;
  /** Why the seat map did not come. */
  mapError: string | null;
  /** The reserved section whose seats are showing. */
  openSection: OpenSection | null;
  /** Places chosen per general admission section. */
  quantities: Record<string, number>;
  selection: { lines: TicketLine[]; count: number; totalMinor: number; currency: string };
  busy: boolean;
  error: Problem | null;
  /** A hold the buyer already has for this event. They pay for it, or it runs out, before they choose again. */
  activeHold: { href: string; until: string } | null;
  /** They tried to choose again all the same, so it is said at the seats, where they are looking. */
  holdRefused: boolean;
  onRetryMap(): unknown;
  onOpenSection(sectionId: string | null): void;
  onToggleSeat(index: number): void;
  onQuantity(sectionId: string, quantity: number): void;
  onHold(): void;
  onReport(report: Report): Promise<unknown>;
}
