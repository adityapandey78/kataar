import type { ReactNode } from 'react';
import type { OrganizerProfile, Picture } from '@kataar/shared';
import type { EventSection, SeatMapRow, SeriesDates } from '@/common/types/event';
import type { MAP_PRESS } from '@/modules/event/constants/seats';
import type { QueueScene } from '@/modules/event/constants/waiting-room';
import type {
  BuyerRoom,
  EventScreenProps,
  OpenSection,
  VenueMapData,
} from '@/modules/event/types/event';
import type { DayToChoose } from '@/modules/event/types/helpers';

export interface FrameProps {
  eventId: string;
  /** Unknown while the event loads. Its poster is not: the id is enough to print it. */
  name?: string;
  picture?: Picture | null;
  /** Leaves more of a phone's first screen to what is below the poster. */
  low?: boolean;
  children: ReactNode;
}

export interface DatesOfEvent {
  /** Null: they did not come. */
  series: SeriesDates | null;
  /** The date that was pressed and is on its way. */
  going: string | null;
  /** This page is one that a press has just brought, so the keyboard has to be put back where it was. */
  isNext: boolean;
  onChoose(id: string): void;
  onRetry(): void;
}

export interface TicketProps {
  name: string;
  day: DayToChoose;
  timezone: string;
  isChosen: boolean;
  isGoing: boolean;
  onChoose(): void;
}

export interface LinePictureProps {
  seed: string;
  scene: QueueScene;
  /** People between the buyer and the show. */
  ahead?: number;
  /** The buyer is one of them, in pink. */
  joined?: boolean;
  soldOut?: boolean;
}

export interface Place {
  x: number;
  size: number;
}

export interface MomentProps {
  title: string;
  icon?: ReactNode;
  figure: ReactNode;
  /** What the figure counts. */
  under: ReactNode;
  scene: QueueScene;
  ahead?: number;
  joined?: boolean;
  soldOut?: boolean;
  /** What happens next. */
  words: string;
  /** For a screen reader, when it changes. Never something that ticks. */
  news?: string;
  /** The same, for what cannot wait. */
  call?: string;
  action?: ReactNode;
}

export type OpeningProps = Pick<
  EventScreenProps,
  'event' | 'opensAt' | 'now' | 'signedOut' | 'signInHref' | 'error'
> & {
  soldOut: boolean;
  /** Something is chosen, so the way to the seats is known. */
  choosing: boolean;
  onLook(): void;
};

export interface SeatGridProps {
  rows: SeatMapRow[];
  section: Pick<OpenSection, 'isFree' | 'isSelected'>;
  name: string;
  /** The buyer is at the ticket limit: only selected seats respond. */
  full: boolean;
  onToggle(index: number): void;
}

export type SelectionBarProps = Pick<
  EventScreenProps,
  'selection' | 'signedOut' | 'busy' | 'onHold' | 'room' | 'now'
> & {
  /** Leads to the seats. For someone who has chosen nothing yet and may be looking at another part of the page. */
  onLook?(): void;
};

export type SeatSheetProps = Pick<
  EventScreenProps,
  | 'event'
  | 'signedOut'
  | 'mapError'
  | 'onRetryMap'
  | 'availability'
  | 'selection'
  | 'quantities'
  | 'busy'
  | 'error'
  | 'live'
  | 'room'
  | 'now'
  | 'onOpenSection'
  | 'onToggleSeat'
  | 'onHold'
> & { openSection: OpenSection };

export type SectionListProps = Pick<
  EventScreenProps,
  | 'event'
  | 'batches'
  | 'availability'
  | 'quantities'
  | 'selection'
  | 'busy'
  | 'onOpenSection'
  | 'onQuantity'
> & {
  canChoose: boolean;
  closed: boolean;
  /** Whether it is known which places are free. For someone in the waiting room it is not. */
  known: boolean;
};

export interface SellerProps {
  store: { name: string; slug: string };
  seller: OrganizerProfile | null;
}

export interface TellMeProps {
  event: { id: string; name: string };
  storeSlug: string;
  /** Null for whoever is signed out: pressing asks them to sign in first. */
  email: string | null;
  /** While a crowd waits on this page. */
  quiet: boolean;
}

export type Target =
  | { does: typeof MAP_PRESS.NOTHING | typeof MAP_PRESS.ZOOM_IN }
  | { does: typeof MAP_PRESS.OPEN_SECTION; sectionId: string }
  | {
      does: typeof MAP_PRESS.PICK | typeof MAP_PRESS.EXPLAIN;
      index: number;
      mine: boolean;
      free: boolean;
      label: string;
    };

export interface VenueMapProps {
  /** Null while it loads. Its place is there from the start, so that the list below never moves. */
  map: VenueMapData | null;
  /** Why it did not come. */
  error: string | null;
  onRetry(): unknown;
  sections: EventSection[];
  /** Whether it is known which seats are free. While it is not, the map shows none as taken, and does not explain what that looks like. */
  known: boolean;
  /** Whether seats can be picked now; the map can be looked around either way. */
  canChoose: boolean;
  /** What to say when a free seat is tapped but cannot be chosen yet. */
  whyNot: string | null;
  /** Set when the buyer is at the ticket limit. */
  limit: number | null;
  onToggleSeat(index: number): void;
  onStandingSection(id: string): void;
}

export type WaitingRoomProps = Pick<
  EventScreenProps,
  'event' | 'opensAt' | 'now' | 'signedOut' | 'signInHref' | 'going' | 'error'
> & { room: BuyerRoom; soldOut: boolean };
