'use client';
import { useMemo, useState } from 'react';
import {
  findEndedBatches,
  getShownBatchIds,
  priceIncreaseNotice,
} from '@/modules/event/helpers/batches';
import type { SeenPrice } from '@/modules/event/types/helpers';
import type { UseSeenPriceOptions } from '@/modules/event/types/hooks';

/** Notices when what is picked costs more than the buyer has read: somebody who is about to press Hold must not miss that. */
export const useSeenPrice = ({
  sales: { event, pricedAt },
  seats: { selection, summary },
  isPaused,
  onPriceIncrease,
}: UseSeenPriceOptions) => {
  const { count, totalMinor, currency } = summary;
  const batchIds = useMemo(() => getShownBatchIds(event, pricedAt), [event, pricedAt]);
  const [seenPrice, setSeenPrice] = useState<SeenPrice>({
    selection,
    count: 0,
    totalMinor: 0,
    batchIds: new Set(),
  });

  const isSameChoice = seenPrice.selection === selection && seenPrice.count === count;
  const isUpToDate =
    isSameChoice && seenPrice.totalMinor === totalMinor && seenPrice.batchIds === batchIds;
  if (!isPaused && !isUpToDate) {
    if (isSameChoice && totalMinor > seenPrice.totalMinor) {
      onPriceIncrease(
        priceIncreaseNotice(
          { totalMinor, currency, over: findEndedBatches(event, seenPrice.batchIds, pricedAt) },
          {
            count,
            previousTotalMinor: seenPrice.totalMinor,
            seenBatchIds: seenPrice.batchIds,
          },
        ),
      );
    }
    setSeenPrice({ selection, count, totalMinor, batchIds });
  }
  return { batchIds, seenPrice, setSeenPrice };
};
