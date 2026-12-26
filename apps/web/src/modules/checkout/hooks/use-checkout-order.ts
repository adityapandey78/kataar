'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { HOLD_ERROR } from '@kataar/shared';
import { SIGN } from '@/common/constants/moods';
import { announceFailed } from '@/common/helpers/announce-result';
import { dismissToastsFor, toastFailed } from '@/common/helpers/toast';
import { clockOffset, secondsUntil, useServerTime } from '@/common/hooks/use-server-time';
import { codeOf, isRefusal } from '@/common/services/api';
import type { EventDetails } from '@/common/types/event';
import { PAYMENT_WINDOW, type PaymentWindow } from '@/modules/checkout/constants/checkout';
import { PURCHASE } from '@/modules/checkout/constants/purchase';
import {
  IDLE_POLL_MS,
  MISSES_BEFORE_NOTICE,
  RETRY_MS,
  SETTLING_POLL_MS,
} from '@/modules/checkout/constants/timing';
import {
  paymentMessages,
  purchaseMessages,
  toOrderProblem,
  toPaymentProblem,
  WINDOW_CLOSED,
} from '@/modules/checkout/helpers/checkout-messages';
import {
  canStillChange,
  getCheckoutState,
  isSettling,
} from '@/modules/checkout/helpers/checkout-state';
import { countTickets } from '@/modules/checkout/helpers/order';
import { readPaymentWindow, rememberPaid } from '@/modules/checkout/helpers/paid-storage';
import {
  claimHold,
  getCheckout,
  getHeldEvent,
  getHold,
  startCheckout,
} from '@/modules/checkout/services/checkout-api';
import { payWithRazorpay } from '@/modules/checkout/services/razorpay';
import type { Order } from '@/modules/checkout/types/checkout';
import type { Problem } from '@/modules/checkout/types/helpers';

const loadOrder = async (
  storeSlug: string,
  holdId: string,
  knownEvent: EventDetails | null,
): Promise<Order> => {
  const hold = await getHold(storeSlug, holdId);
  const clockOffsetMs = clockOffset(hold.now);
  const [firstEvent, checkout] = await Promise.all([
    knownEvent ?? getHeldEvent(storeSlug, hold.eventId),
    hold.checkoutId ? getCheckout(storeSlug, hold.checkoutId) : null,
  ]);
  // The event may have been cancelled meanwhile, and that be why the money goes back
  const mayBeCancelled = checkout !== null && checkout.refunds.length > 0 && !firstEvent.cancelled;
  const event = mayBeCancelled ? await getHeldEvent(storeSlug, hold.eventId) : firstEvent;
  return { hold, checkout, event, clockOffsetMs };
};

const pollDelay = (misses: number, isAnswerNear: boolean): number => {
  if (misses > 0) {
    return RETRY_MS * (1 + Math.random());
  }
  return isAnswerNear ? SETTLING_POLL_MS : IDLE_POLL_MS;
};

export const useCheckoutOrder = (storeSlug: string, holdId: string, email: string | undefined) => {
  const [order, setOrder] = useState<Order | null>(null);
  const [paymentWindow, setPaymentWindow] = useState<PaymentWindow>(() =>
    readPaymentWindow(holdId),
  );
  const [problem, setProblem] = useState<Problem | null>(null);
  const [isUnreachable, setIsUnreachable] = useState(false);
  // Fetched once: all that can change during a checkout is that it is cancelled
  const eventRef = useRef<EventDetails>(null);
  const now = useServerTime(order?.clockOffsetMs ?? 0);

  const refresh = useCallback(async () => {
    const latest = await loadOrder(storeSlug, holdId, eventRef.current);
    eventRef.current = latest.event;
    setOrder(latest);
  }, [storeSlug, holdId]);

  const state =
    order && getCheckoutState(order.hold, order.checkout, paymentWindow, order.event.cancelled);
  const secondsLeft = order ? secondsUntil(order.hold.expiresAt, now) : 0;
  const isAnswerNear = isSettling(state, secondsLeft);
  const isPolling = email !== undefined && (state === null || canStillChange(state));

  useEffect(() => {
    if (!isPolling) {
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    let isStopped = false;
    let misses = 0;
    const poll = async () => {
      try {
        await refresh();
        misses = 0;
      } catch (error) {
        // A missing hold will not appear later
        if (isRefusal(error)) {
          setProblem(toOrderProblem(error, email));
          return;
        }
        misses++;
      }
      if (isStopped) {
        return;
      }
      setIsUnreachable(misses >= MISSES_BEFORE_NOTICE);
      timer = setTimeout(() => void poll(), pollDelay(misses, isAnswerNear));
    };
    void poll();
    return () => {
      isStopped = true;
      clearTimeout(timer);
    };
  }, [isPolling, email, isAnswerNear, refresh]);

  const claim = async () => {
    await claimHold(storeSlug, holdId);
    // They have the tickets, and if this fails the next look shows them
    await refresh().catch(() => undefined);
  };

  const payInWindow = async (unpaid: Order, storeName: string, payerEmail: string) => {
    const checkout = await startCheckout(storeSlug, holdId);
    setOrder({ ...unpaid, hold: { ...unpaid.hold, checkoutId: checkout.id }, checkout });
    const isPaid = await payWithRazorpay({
      keyId: checkout.clientParams?.keyId ?? '',
      orderId: checkout.clientParams?.orderId ?? '',
      storeName,
      description: unpaid.event.name,
      email: payerEmail,
    });
    setPaymentWindow(isPaid ? PAYMENT_WINDOW.PAID : PAYMENT_WINDOW.CLOSED);
    if (isPaid) {
      rememberPaid(holdId);
      return;
    }
    setProblem(WINDOW_CLOSED);
    toastFailed(WINDOW_CLOSED.title, { icon: SIGN.ALERT, operation: PURCHASE });
  };

  const showFailure = ({ hold, event }: Order, isFree: boolean, error: unknown) => {
    if (codeOf(error) === HOLD_ERROR.EVENT_CANCELLED) {
      // Then the page says so in place of "Pay". If asking fails now, the next look brings it
      eventRef.current = null;
      refresh().catch(() => undefined);
    }
    setPaymentWindow(PAYMENT_WINDOW.CLOSED);
    const mayHavePaidBefore = hold.checkoutId !== null;
    setProblem(toPaymentProblem(error, { isFree, mayHavePaidBefore }));
    const messages = isFree
      ? purchaseMessages(event.name, countTickets(hold))
      : paymentMessages(mayHavePaidBefore);
    announceFailed(PURCHASE, messages, error);
  };

  const pay = async (unpaid: Order, storeName: string, payerEmail: string) => {
    const isFree = unpaid.hold.totalMinor === 0;
    setProblem(null);
    dismissToastsFor(PURCHASE);
    setPaymentWindow(PAYMENT_WINDOW.OPEN);
    try {
      await (isFree ? claim() : payInWindow(unpaid, storeName, payerEmail));
    } catch (error) {
      showFailure(unpaid, isFree, error);
    }
  };

  return { order, state, secondsLeft, problem, isUnreachable, pay };
};
