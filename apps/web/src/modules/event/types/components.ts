import type { ReactNode, RefObject } from 'react';
import type { OrganizerProfile, Picture, ReportReason } from '@kataar/shared';
import type { EventDetails, EventSection, SeatMapRow, SeriesDates } from '@/common/types/event';
import type { Point } from '@/common/types/helpers';
import type { MAP_PRESS } from '@/modules/event/constants/seats';
import type { QueueScene } from '@/modules/event/constants/waiting-room';
import type {
  BuyerRoom,
  EventScreenProps,
  OpenSection,
  VenueMapData,
} from '@/modules/event/types/event';
import type { DayToChoose, EventScreenState, Report } from '@/modules/event/types/helpers';
import type { CounterPlaces } from '@/modules/event/types/hooks';

export interface EventFrameProps {
  eventId: string;
  name?: string;
  picture?: Picture | null;
  isCompact?: boolean;
  children: ReactNode;
}

export interface SeriesDatesProps {
  /** Null: they did not come. */
  series: SeriesDates | null;
  loadingDateId: string | null;
  /** A press has just brought this date, so the keyboard has to be put back where it was. */
  wasJustChosen: boolean;
  onChoose(id: string): void;
  onRetry(): void;
}

export interface DateRowProps {
  name: string;
  series: SeriesDates;
  days: DayToChoose[];
  eventId: string;
  chosenDay: DayToChoose | undefined;
  timezone: string;
  isLoading: boolean;
  wasJustChosen: boolean;
  onChooseDay(day: DayToChoose): void;
}

export interface TimeChipsProps {
  name: string;
  times: DayToChoose['times'];
  chosenId: string;
  timezone: string;
  onChoose(id: string): void;
}

export interface DateTicketProps {
  name: string;
  day: DayToChoose;
  timezone: string;
  isChosen: boolean;
  isLoading: boolean;
  onChoose(): void;
}

export interface QueuePictureProps {
  seed: string;
  scene: QueueScene;
  ahead?: number;
  hasJoined?: boolean;
  isSoldOut?: boolean;
}

export interface StrokePosition {
  x: number;
  size: number;
}

export interface WaitingMoment {
  title: string;
  icon?: ReactNode;
  figure: ReactNode;
  caption: ReactNode;
  scene: QueueScene;
  ahead?: number;
  hasJoined?: boolean;
  isSoldOut?: boolean;
  explanation: string;
  /** For a screen reader, when it changes. Never something that ticks. */
  politeAnnouncement?: string;
  urgentAnnouncement?: string;
  action?: ReactNode;
}

export type OpeningProps = Pick<
  EventScreenProps,
  'event' | 'opensAt' | 'now' | 'signedOut' | 'signInHref' | 'error'
> & {
  isSoldOut: boolean;
  hasChosen: boolean;
  onShowSeats(): void;
};

export interface SeatGridProps {
  rows: SeatMapRow[];
  section: Pick<OpenSection, 'isFree' | 'isSelected'>;
  sectionName: string;
  /** Only selected seats respond then. */
  isAtLimit: boolean;
  onToggle(index: number): void;
}

export type SelectionBarProps = Pick<
  EventScreenProps,
  'selection' | 'signedOut' | 'busy' | 'onHold' | 'room' | 'now'
> & {
  onShowSeats?(): void;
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
  isClosed: boolean;
  isAvailabilityKnown: boolean;
};

export type SectionRowProps = Pick<
  SectionListProps,
  'busy' | 'canChoose' | 'isClosed' | 'isAvailabilityKnown' | 'onOpenSection' | 'onQuantity'
> & {
  section: EventSection;
  colour: string | undefined;
  batchName: string | undefined;
  left: number | null;
  isLoading: boolean;
  quantity: number;
  ticketsUntilLimit: number;
};

export interface SellerProps {
  store: { name: string; slug: string };
  seller: OrganizerProfile | null;
}

export interface NotifyWhenAvailableProps {
  event: { id: string; name: string };
  storeSlug: string;
  email: string | null;
  isQuiet: boolean;
}

export type MapTarget =
  | { press: typeof MAP_PRESS.NOTHING | typeof MAP_PRESS.ZOOM_IN }
  | { press: typeof MAP_PRESS.OPEN_SECTION; sectionId: string }
  | {
      press: typeof MAP_PRESS.PICK | typeof MAP_PRESS.EXPLAIN;
      index: number;
      isSelected: boolean;
      isFree: boolean;
      label: string;
    };

export interface MapNoteContent extends Point {
  text: string;
  pushedBy: number;
}

export interface MapControlsProps {
  isReady: boolean;
  isZoomed: boolean;
  onShowWhole(): void;
  onZoom(factor: number): void;
}

export interface VenueMapProps {
  /** Null while it loads. Its place is there from the start, so that the list below never moves. */
  map: VenueMapData | null;
  error: string | null;
  onRetry(): unknown;
  sections: EventSection[];
  /** While it is not known which seats are free, the map shows none as taken, and does not explain what that looks like. */
  isAvailabilityKnown: boolean;
  canChoose: boolean;
  cannotChooseReason: string | null;
  reachedLimit: number | null;
  onToggleSeat(index: number): void;
  onStandingSection(id: string): void;
}

export type WaitingRoomProps = Pick<
  EventScreenProps,
  'event' | 'opensAt' | 'now' | 'signedOut' | 'signInHref' | 'ownedTickets' | 'error'
> & { room: BuyerRoom; isSoldOut: boolean };

export type EventPartProps = EventScreenProps & { state: EventScreenState };

export interface ReportForm {
  reason: ReportReason | null;
  details: string;
  email: string;
}

export interface ReportFormProps {
  titleId: string;
  busy: boolean;
  error: string | null;
  onSubmit(report: Report): void;
  onCancel(): void;
}

export interface CounterProps {
  storeSlug: string;
  event: EventDetails;
  cannotSellReason: string | null;
  onPricesChanged(): unknown;
}

export interface CounterPlacesProps {
  places: CounterPlaces;
  holdButtonRef: RefObject<HTMLButtonElement | null>;
}
