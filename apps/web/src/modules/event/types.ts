import type { PlacedSection } from '@/common/helpers/seat-geometry';
import type { EventDetails, SeatMapRow, Stage, TicketLine } from '@/common/types/event';
import type { Viewer } from '@/common/types/viewer';

// The contract between how the event page looks (components) and what it does (pages/event-page.tsx, which owns data,
// session and network). A component keeps only visual state, such as an open sheet.

export interface SectionAvailability {
  /** Seats or places left; null until live data arrives. */
  left: number | null;
}

export interface OpenSection {
  id: string;
  rows: SeatMapRow[];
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
  | { name: 'asking' }
  /** Has not joined, or is signed out. */
  | { name: 'outside'; soldOut: boolean }
  /** Joined before the opening. */
  | { name: 'lobby' }
  /** Sales have opened, and the draw is a moment away. */
  | { name: 'drawing' }
  /** `number` is their position, `ahead` how many are called before them, `minutes` a guess once there is something to guess from. */
  | { name: 'line'; number: number; ahead: number; minutes: number | null }
  /** It is their turn, and they are being let in. Longer than a moment only when everyone inside is still choosing. */
  | { name: 'called' }
  | { name: 'inside'; until: string }
  /** Their time is up, or they have bought. They may join again, at the end. */
  | { name: 'over' }
  /** They keep their place: tickets come back when someone does not pay. */
  | { name: 'sold_out'; number: number; ahead: number };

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
  /** Back to where the event was found; null for someone who came another way. */
  exploreHref: string | null;
  event: EventDetails;
  viewer: Viewer;
  signInHref: string;
  /** When sales open; null once they have. */
  opensAt: string | null;
  /** The server's time, a second old at most. */
  now: number;
  /** Null for an event without a waiting room. */
  room: BuyerRoom | null;
  /** Whether live updates are arriving right now; null while the first ones are on their way. */
  live: boolean | null;
  availability: Record<string, SectionAvailability>;
  /** Null while loading, and for a venue whose sections have no positions. */
  map: VenueMapData | null;
  /** The reserved section whose seats are showing. */
  openSection: OpenSection | null;
  /** Places chosen per general admission section. */
  quantities: Record<string, number>;
  selection: { lines: TicketLine[]; count: number; totalMinor: number; currency: string };
  busy: boolean;
  error: string | null;
  /** A hold the buyer already has for this event; they must pay for it or release it before choosing again. */
  activeHoldHref: string | null;
  onOpenSection(sectionId: string | null): void;
  onToggleSeat(index: number): void;
  onQuantity(sectionId: string, quantity: number): void;
  onHold(): void;
}
