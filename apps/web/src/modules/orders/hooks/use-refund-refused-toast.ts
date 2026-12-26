'use client';
import { useEffect, useRef } from 'react';
import { SIGN } from '@/common/constants/moods';
import { dismissToastsFor, toastFailed } from '@/common/helpers/toast';
import type { OrderDetails } from '@/common/types/services';
import { formatOwedToBuyer } from '@/modules/orders/helpers/order-messages';

export const useRefundRefusedToast = (
  order: OrderDetails | null | undefined,
  isPending: boolean,
) => {
  // The ref itself also tells the toasts apart: a new try takes away the one about the last
  const wasPending = useRef(false);
  const refusedMoney = order?.refundRefused ? formatOwedToBuyer(order) : null;
  useEffect(() => {
    if (wasPending.current && !isPending && refusedMoney) {
      toastFailed(`Refund refused: ${refusedMoney}`, { icon: SIGN.ALERT, operation: wasPending });
    }
    if (isPending) {
      dismissToastsFor(wasPending);
    }
    wasPending.current = isPending;
  }, [isPending, refusedMoney]);
};
