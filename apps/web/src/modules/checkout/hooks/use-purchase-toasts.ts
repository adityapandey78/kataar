'use client';
import { useEffect, useRef } from 'react';
import { announceDone } from '@/common/helpers/announce-result';
import { dismissToastsFor } from '@/common/helpers/toast';
import { CHECKOUT_STATE, type CheckoutState } from '@/modules/checkout/constants/checkout';
import { PURCHASE } from '@/modules/checkout/constants/purchase';
import { purchaseMessages } from '@/modules/checkout/helpers/checkout-messages';

export const usePurchaseToasts = (
  state: CheckoutState | null,
  eventName: string,
  ticketCount: number,
) => {
  const wasOpenRef = useRef(false);
  useEffect(() => {
    switch (state) {
      case null:
        return;
      case CHECKOUT_STATE.READY:
      case CHECKOUT_STATE.PAYING:
      case CHECKOUT_STATE.CONFIRMING:
        wasOpenRef.current = true;
        return;
      case CHECKOUT_STATE.CONFIRMED:
        dismissToastsFor(PURCHASE);
        // Not for whoever opens the page of an order they have had for days
        if (wasOpenRef.current) {
          announceDone(PURCHASE, purchaseMessages(eventName, ticketCount), undefined);
        }
        wasOpenRef.current = false;
        return;
      case CHECKOUT_STATE.EXPIRED:
      case CHECKOUT_STATE.REFUNDING:
      case CHECKOUT_STATE.CANCELLED:
        // The largest words on the page say it, and "no payment has reached us" may be wrong by now
        dismissToastsFor(PURCHASE);
    }
  }, [state, eventName, ticketCount]);
};
