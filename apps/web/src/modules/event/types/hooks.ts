import type { AvailabilityState, Json, RoomAdmission, RoomPlace, RoomView } from '@kataar/shared';
import type { useAction } from '@/common/hooks/use-action';
import type { NoticeContent } from '@/common/types/components';
import type { EventDetails } from '@/common/types/event';
import type { RunWithBotCheck } from '@/common/types/hooks';
import type { Viewer } from '@/common/types/viewer';
import type { MapPress } from '@/modules/event/constants/seats';
import type { useBuyerSelection } from '@/modules/event/hooks/use-buyer-selection';
import type { useCounterPlaces } from '@/modules/event/hooks/use-counter-places';
import type { useEventSales } from '@/modules/event/hooks/use-event-sales';
import type { useMapCamera } from '@/modules/event/hooks/use-map-camera';
import type { useOwnTickets } from '@/modules/event/hooks/use-own-tickets';
import type { useSeatSelection } from '@/modules/event/hooks/use-seat-selection';
import type { MapNoteContent } from '@/modules/event/types/components';
import type { Problem } from '@/modules/event/types/event';
import type { HeldTickets, Selection } from '@/modules/event/types/helpers';
import type { CarriedSelection } from '@/modules/event/types/pages';

export type MapCamera = ReturnType<typeof useMapCamera>;
type EventSales = ReturnType<typeof useEventSales>;
type OwnTickets = ReturnType<typeof useOwnTickets>;
export type CounterPlaces = ReturnType<typeof useCounterPlaces>;
type SeatSelection = ReturnType<typeof useSeatSelection>;
type BuyerSelection = ReturnType<typeof useBuyerSelection>;

export type UseJoinRoomOptions = Pick<
  UseRoomOptions,
  'refetchEvent' | 'onSignedOut' | 'onError' | 'runWithCheck'
> & {
  storeSlug: string;
  eventId: string;
  isSignedIn: boolean;
  areSalesOpen: boolean;
  onJoined(place: RoomPlace): void;
};

export interface UseOpeningOptions {
  /** Not for an event with a waiting room: its gate says when it opens. */
  isRunning: boolean;
  refetchEvent(withinMs: number): void;
}

export interface UseRoomOptions {
  isRunning: boolean;
  viewer: Viewer;
  isViewerKnown: boolean;
  onClosed(): void;
  refetchEvent(withinMs?: number): void;
  onSignedOut(): void;
  onError(problem: Problem | null): void;
  runWithCheck: RunWithBotCheck;
}

/** The callbacks must keep their identity: new ones ask the gate again at once. */
export interface UseRoomPollingOptions {
  isRunning: boolean;
  placeNumber: number | undefined;
  hasSalesOpened: boolean;
  onAnswer(latest: Json<RoomView>): void;
  onRoomGone(): void;
}

export interface UseRoomEntryOptions {
  onAdmitted(admission: Json<RoomAdmission>): void;
  onTurnOver(): void;
  onPlaceLost(): void;
}

export type UseEventSalesOptions = Pick<
  UseRoomOptions,
  'viewer' | 'isViewerKnown' | 'onSignedOut' | 'onError' | 'runWithCheck'
>;

export interface UseSeatSelectionOptions {
  storeSlug: string;
  event: EventDetails;
  availability: AvailabilityState | null;
  live: boolean | null;
  isAvailabilityKnown: boolean;
  createInitialSelection(): Selection;
  /** Seats that turn up as taken stay picked for now. */
  isPaused: boolean;
  onSeatsTaken(notice: NoticeContent): void;
}

export interface UseBuyerSelectionOptions {
  storeSlug: string;
  sales: EventSales;
  carried: CarriedSelection;
  isHolding: boolean;
  mayHoldTickets: boolean;
  /** Null when they choose something else, and what was said is no longer true. */
  onNotice(notice: NoticeContent | null): void;
}

export interface UseSeenPriceOptions {
  sales: Pick<EventSales, 'event' | 'pricedAt'>;
  seats: SeatSelection;
  isPaused: boolean;
  onPriceIncrease(notice: NoticeContent): void;
}

export interface UseHoldTicketsOptions {
  storeSlug: string;
  sales: EventSales;
  buyerSelection: BuyerSelection;
  ownTickets: OwnTickets;
  runWithCheck: RunWithBotCheck;
  signedOut: boolean;
  setIsHolding(isHolding: boolean): void;
  setError(problem: Problem | null): void;
}

export type HoldFailureContext = Pick<
  UseHoldTicketsOptions,
  'sales' | 'buyerSelection' | 'ownTickets' | 'setError'
> & { toastSubject: object; signInToHold(): void };

export interface UseCounterPlacesOptions {
  storeSlug: string;
  event: EventDetails;
  onHeld(held: HeldTickets): void;
  onPricesChanged(): unknown;
}

export interface UseMapPressesOptions {
  setNote(note: MapNoteContent | null): void;
  setPressUnderMouse(press: MapPress): void;
}

export interface UseNumberKeysOptions {
  maxTickets: number;
  isActive: boolean;
  onNumber(count: number): void;
}

export interface UseDoorHoldOptions {
  /** The page's own, which says that it is busy: what is picked must not change meanwhile. */
  run: ReturnType<typeof useAction>['run'];
  storeSlug: string;
  event: EventDetails;
  pricedAt: number;
  seats: SeatSelection;
  onNotice(notice: NoticeContent | null): void;
  onHeld(held: HeldTickets): void;
  /** The organizer may have changed the batches since the page was opened. */
  onPricesChanged(): unknown;
  attempt: HoldAttempt | null;
  setAttempt(attempt: HoldAttempt | null): void;
}

/** What was asked for and not answered yet. Sent again with the same key it has to be the same request, whatever the tickets cost by now. */
export interface HoldAttempt {
  key: string;
  expectedTotalMinor: number;
}
