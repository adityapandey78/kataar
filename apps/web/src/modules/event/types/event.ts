import type { NoticeContent } from '@/common/types/components';
import type { EventDetails, SeatMapRow, Stage, TicketLine } from '@/common/types/event';
import type { PlacedSection } from '@/common/types/helpers';
import type { ROOM_STEP } from '@/modules/event/constants/waiting-room';
import type { SeriesDatesProps } from '@/modules/event/types/components';
import type { BatchList, Report } from '@/modules/event/types/helpers';

export interface Problem extends NoticeContent {
  hasReachedPersonLimit?: true;
}

export interface SectionAvailability {
  /** Seats or places left; null while that is not known. */
  left: number | null;
  isLoading: boolean;
}

export interface OpenSection {
  id: string;
  rows: SeatMapRow[] | null;
  isFree(index: number): boolean;
  isSelected(index: number): boolean;
}

/** New functions mean new seat states, so they must keep their identity while nothing changed. */
export interface VenueMapData {
  sections: PlacedSection[];
  stage: Stage | null;
  isFree(index: number): boolean;
  isSelected(index: number): boolean;
}

export type RoomStep =
  | { name: typeof ROOM_STEP.ASKING }
  | { name: typeof ROOM_STEP.OUTSIDE; soldOut: boolean }
  | { name: typeof ROOM_STEP.LOBBY }
  | { name: typeof ROOM_STEP.DRAWING }
  /** `number` is their position, `ahead` how many are called before them, `minutes` a guess once there is something to guess from. */
  | { name: typeof ROOM_STEP.IN_QUEUE; number: number; ahead: number; minutes: number | null }
  | { name: typeof ROOM_STEP.CALLED }
  | { name: typeof ROOM_STEP.INSIDE; until: string }
  | { name: typeof ROOM_STEP.OVER }
  | { name: typeof ROOM_STEP.SOLD_OUT; number: number; ahead: number };

export interface BuyerRoom {
  step: RoomStep;
  isJoining: boolean;
  /** Places are kept meanwhile. */
  isReconnecting: boolean;
  onJoin(): void;
}

export interface EventScreenProps {
  storeSlug: string;
  storeName: string;
  event: EventDetails;
  dates: SeriesDatesProps | null;
  /** For certain. Until it is known, and when it cannot be found out, the page is as for someone signed in: holding seats asks then. */
  signedOut: boolean;
  signInHref: string;
  opensAt: string | null;
  /** The server's time, a second old at most. */
  now: number;
  room: BuyerRoom | null;
  /** From 12 hours after its end. */
  hasEnded: boolean;
  ownedTicketCount: number;
  email: string | null;
  ownedTickets: { lines: TicketLine[]; href: string } | null;
  /** Whether live updates are arriving right now; null while the first ones are on their way. */
  live: boolean | null;
  batches: BatchList[];
  availability: Record<string, SectionAvailability>;
  /** Null while loading, and for a venue without a map. `event.hasMap` tells which. */
  map: VenueMapData | null;
  mapError: string | null;
  openSection: OpenSection | null;
  quantities: Record<string, number>;
  selection: { lines: TicketLine[]; count: number; totalMinor: number; currency: string };
  busy: boolean;
  error: Problem | null;
  activeHold: { href: string; until: string } | null;
  isHoldRefused: boolean;
  onRetryMap(): unknown;
  onOpenSection(sectionId: string | null): void;
  onToggleSeat(index: number): void;
  onQuantity(sectionId: string, quantity: number): void;
  onHold(): void;
  onReport(report: Report): Promise<unknown>;
}
