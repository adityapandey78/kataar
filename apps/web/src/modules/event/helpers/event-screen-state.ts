import { EVENT_STATUS } from '@kataar/shared';
import { PAGE_STATE, type PageState } from '@/modules/event/constants/page-state';
import { ROOM_STEP } from '@/modules/event/constants/waiting-room';
import type { EventScreenProps } from '@/modules/event/types/event';
import type { EventScreenState } from '@/modules/event/types/helpers';

const NOT_FOR_SALE: ReadonlySet<PageState> = new Set([
  PAGE_STATE.CANCELLED,
  PAGE_STATE.ENDED,
  PAGE_STATE.STOPPED,
]);

export const isNotForSale = (pageState: PageState): boolean => NOT_FOR_SALE.has(pageState);

/** `hasSeenCountdown`: the page has stood open since before the opening. */
export const eventScreenState = (
  props: Pick<
    EventScreenProps,
    'event' | 'opensAt' | 'room' | 'hasEnded' | 'availability' | 'activeHold' | 'error'
  >,
  hasSeenCountdown: boolean,
): EventScreenState => {
  const { event, opensAt, room, availability, activeHold, error } = props;
  const step = room?.step;
  const isClosed = event.status === EVENT_STATUS.CLOSED;
  const isAvailabilityKnown = room === null || step?.name === ROOM_STEP.INSIDE;
  const isOpen = !isClosed && opensAt === null && isAvailabilityKnown;
  const isSoldOut =
    event.sections.length > 0 &&
    event.sections.every((section) => availability[section.id]?.left === 0);
  const isRoomSoldOut =
    step?.name === ROOM_STEP.SOLD_OUT || (step?.name === ROOM_STEP.OUTSIDE && step.soldOut);
  const hasReachedPersonLimit = error?.hasReachedPersonLimit ?? false;
  const hasWaitingRoom = !isClosed && room !== null;
  const hasOpening = !isClosed && room === null && (hasSeenCountdown || opensAt !== null);

  const pageState = (): PageState => {
    if (event.cancelled) {
      return PAGE_STATE.CANCELLED;
    }
    if (props.hasEnded) {
      return PAGE_STATE.ENDED;
    }
    if (event.stopped) {
      return PAGE_STATE.STOPPED;
    }
    if (isClosed) {
      return PAGE_STATE.CLOSED;
    }
    return isSoldOut && !hasWaitingRoom && !hasOpening ? PAGE_STATE.SOLD_OUT : PAGE_STATE.ON_SALE;
  };

  return {
    pageState: pageState(),
    hasWaitingRoom,
    hasOpening,
    isClosed,
    isOpen,
    canChoose: isOpen && !isSoldOut && activeHold === null && !hasReachedPersonLimit,
    isAvailabilityKnown,
    isSoldOut,
    isNothingLeft: isSoldOut || isRoomSoldOut,
    hasReachedPersonLimit,
  };
};
