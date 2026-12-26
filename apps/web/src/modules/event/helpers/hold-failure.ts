import { HOLD_ERROR, type PriceChange } from '@kataar/shared';
import { announceFailed } from '@/common/helpers/announce-result';
import { ApiError, isOutcomeUnknown, messageOf, codeOf, statusOf } from '@/common/services/api';
import { REFETCH_SPREAD_MS } from '@/modules/event/constants/waiting-room';
import { priceIncreaseNotice } from '@/modules/event/helpers/batches';
import { explainHoldFailure, holdMessages } from '@/modules/event/helpers/event-messages';
import type { HoldFailureContext } from '@/modules/event/types/hooks';

const EVENT_CHANGED: ReadonlySet<string | null> = new Set([
  HOLD_ERROR.EVENT_NOT_ON_SALE,
  HOLD_ERROR.EVENT_STARTED,
  HOLD_ERROR.SALES_ENDED,
  HOLD_ERROR.SALES_NOT_OPEN,
  HOLD_ERROR.BETWEEN_BATCHES,
]);
/** Their turn in the waiting room does not count any more, or there was no waiting room when this page was opened. */
const TURN_OVER: ReadonlySet<string | null> = new Set([
  HOLD_ERROR.NOT_ADMITTED,
  HOLD_ERROR.ADMISSION_USED,
]);

/** `toastSubject` is that of the hold. */
export const holdFailureHandler = ({
  sales,
  buyerSelection,
  ownTickets,
  toastSubject,
  signInToHold,
  setError,
}: HoldFailureContext): ((failure: unknown) => void) => {
  const { event, waitingRoom, refetchEvent } = sales;
  const { seats, price } = buyerSelection;
  const { selection, summary } = seats;

  const endTurn = () => {
    if (sales.room !== null) {
      waitingRoom.endTurn();
    }
  };

  const handlePriceChange = (failure: ApiError) => {
    const change = failure.details as unknown as PriceChange;
    seats.setQuote({ selection, totalMinor: change.totalMinor });
    price.setSeenPrice({ ...price.seenPrice, totalMinor: change.totalMinor });
    // The quote is for this choice alone. That a batch they saw is over, the live connection says to the whole crowd. Otherwise only the event knows what the other places cost now
    const isCrowdTold = change.over.some(({ id }) => price.batchIds.has(id));
    if (!isCrowdTold || !sales.live) {
      refetchEvent(isCrowdTold ? REFETCH_SPREAD_MS : 0);
    }
    announceFailed(toastSubject, holdMessages(event, 0), failure);
    setError(
      priceIncreaseNotice(change, {
        count: summary.count,
        previousTotalMinor: summary.totalMinor,
        seenBatchIds: price.batchIds,
      }),
    );
  };

  const handleRefusal = (failure: unknown) => {
    const problem = explainHoldFailure(failure, event);
    if (problem.hasReachedPersonLimit) {
      buyerSelection.clear();
      endTurn();
    }
    if (problem.hasReachedPersonLimit || isOutcomeUnknown(failure)) {
      void ownTickets.recheck();
    }
    announceFailed(toastSubject, holdMessages(event, 0), failure);
    setError(problem);
  };

  return (failure) => {
    // Tickets that are theirs by now turn up as taken, and must not be called somebody else's
    buyerSelection.setIsHoldUncertain(isOutcomeUnknown(failure));
    if (statusOf(failure) === 401) {
      return signInToHold();
    }
    const code = codeOf(failure);
    if (TURN_OVER.has(code)) {
      endTurn();
    }
    if (code === HOLD_ERROR.SALES_NOT_OPEN) {
      waitingRoom.leaveTurn();
    }
    // The event as it is now says so itself
    if (EVENT_CHANGED.has(code) || TURN_OVER.has(code)) {
      return refetchEvent();
    }
    if (failure instanceof ApiError && code === HOLD_ERROR.PRICE_CHANGED) {
      return handlePriceChange(failure);
    }
    const hasHoldAlready =
      failure instanceof ApiError && typeof failure.details.holdId === 'string';
    if (!hasHoldAlready) {
      return handleRefusal(failure);
    }
    ownTickets.setHoldRefusal(messageOf(failure));
    void ownTickets.recheck();
  };
};
