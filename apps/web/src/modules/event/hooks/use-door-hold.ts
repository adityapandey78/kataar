'use client';
import { HOLD_ERROR, type PriceChange } from '@kataar/shared';
import { MOOD } from '@/common/constants/moods';
import { ApiError, isOutcomeUnknown, isRefusal } from '@/common/services/api';
import { getShownBatchIds, priceIncreaseNotice } from '@/modules/event/helpers/batches';
import { heldAtDoorMessages } from '@/modules/event/helpers/box-office';
import { explainHoldFailure } from '@/modules/event/helpers/event-messages';
import { toStandingRequest } from '@/modules/event/helpers/selection';
import { holdAtDoor } from '@/modules/event/services/box-office-api';
import { seatIdsAt } from '@/modules/event/services/event-api';
import type { UseDoorHoldOptions } from '@/modules/event/types/hooks';

export const useDoorHold = ({
  run,
  storeSlug,
  event,
  pricedAt,
  seats,
  onNotice,
  onHeld,
  onPricesChanged,
  attempt,
  setAttempt,
}: UseDoorHoldOptions): (() => Promise<boolean>) => {
  const { selection, summary, seatMap } = seats;
  const messages = heldAtDoorMessages(summary.count);

  const explainFailure = (failure: unknown, expectedTotalMinor: number) => {
    if (isOutcomeUnknown(failure)) {
      const text = messages.unknownOutcome!.reason;
      return onNotice({ title: 'We could not tell', text, icon: MOOD.OOPS });
    }
    if (!(failure instanceof ApiError) || failure.code !== HOLD_ERROR.PRICE_CHANGED) {
      return onNotice(explainHoldFailure(failure, event));
    }
    const change = failure.details as unknown as PriceChange;
    seats.setQuote({ selection, totalMinor: change.totalMinor });
    onNotice(
      priceIncreaseNotice(change, {
        count: summary.count,
        previousTotalMinor: expectedTotalMinor,
        seenBatchIds: getShownBatchIds(event, pricedAt),
      }),
    );
    void onPricesChanged();
  };

  return () => {
    const { key, expectedTotalMinor } = attempt ?? {
      key: crypto.randomUUID(),
      expectedTotalMinor: summary.totalMinor,
    };
    setAttempt({ key, expectedTotalMinor });
    return run(async () => {
      try {
        const request = {
          seatIds: await seatIdsAt(storeSlug, event.id, seatMap, selection.seats),
          generalAdmission: toStandingRequest(selection),
          expectedTotalMinor,
        };
        const held = await holdAtDoor(event.id, request, key);
        onHeld({ ...held, lines: summary.lines });
      } catch (failure) {
        if (isRefusal(failure) && !isOutcomeUnknown(failure)) {
          setAttempt(null);
        }
        explainFailure(failure, expectedTotalMinor);
        throw failure;
      }
    }, messages);
  };
};
