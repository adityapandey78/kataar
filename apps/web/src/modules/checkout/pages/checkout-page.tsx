'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  EVENT_STATUS,
  HOLD_ERROR,
  REFUND_REASON,
  REFUND_STATUS,
  TICKET_STATUS,
} from '@kataar/shared';
import { SIGN } from '@/common/constants/moods';
import { announceDone, announceFailed } from '@/common/helpers/operation';
import { standingLines } from '@/common/helpers/standing-lines';
import { toastFailed, withdraw } from '@/common/helpers/toast';
import { useAction } from '@/common/hooks/use-action';
import { useForget } from '@/common/hooks/use-answer';
import { useLastExplore } from '@/common/hooks/use-last-explore';
import { useMyTickets } from '@/common/hooks/use-my-tickets';
import { clockOffset, secondsUntil, useServerTime } from '@/common/hooks/use-server-time';
import { useSignedIn } from '@/common/hooks/use-signed-in';
import { type ApiError, isRefusal, NoAnswer } from '@/common/services/api';
import type { MyTicket } from '@/common/services/my-tickets';
import type { EventDetails } from '@/common/types/event';
import { CheckoutLoading } from '@/modules/checkout/components/checkout-loading';
import { CheckoutScreen } from '@/modules/checkout/components/checkout-screen';
import {
  CHECKOUT_STATE,
  PAYMENT_WINDOW,
  PAYMENT_WINDOW_RESULT,
  type PaymentWindow,
} from '@/modules/checkout/constants/checkout';
import {
  IDLE_POLL_MS,
  MISSES_TO_TELL,
  RETRY_MS,
  SETTLING_POLL_MS,
} from '@/modules/checkout/constants/timing';
import {
  checkoutState,
  isSettling,
  mayStillChange,
} from '@/modules/checkout/helpers/checkout-state';
import {
  boughtSays,
  LEFT_WINDOW,
  LEFT_WORDS,
  letGoSays,
  paySays,
  type Problem,
  whyNoOrder,
  whyNotPaid,
} from '@/modules/checkout/helpers/says';
import {
  claimHold,
  getCheckout,
  getHeldEvent,
  getHold,
  releaseHold,
  startCheckout,
} from '@/modules/checkout/services/checkout-api';
import { payWithRazorpay } from '@/modules/checkout/services/razorpay';
import type { Checkout, Hold } from '@/modules/checkout/types';

/** What the failed toasts are about, so that a new try, or tickets that came after all, takes them back. */
const BUYING = {};

interface Order {
  hold: Hold;
  checkout: Checkout | null;
  event: EventDetails;
  clockOffsetMs: number;
}

export const CheckoutPage = ({
  storeName,
  storeSlug,
  holdId,
}: {
  storeName: string;
  storeSlug: string;
  holdId: string;
}) => {
  const router = useRouter();
  const { viewer, error: unknown, refresh: askWho } = useSignedIn(storeSlug);
  const [order, setOrder] = useState<Order | null>(null);
  const [payment, setPayment] = useState<PaymentWindow>(PAYMENT_WINDOW.CLOSED);
  const [unreachable, setUnreachable] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const letGo = useAction();
  const loadedEvent = useRef<EventDetails>(null); // fetched once: all that can change during a checkout is that it is cancelled
  const now = useServerTime(order?.clockOffsetMs ?? 0);

  const email = viewer?.email;
  const exploreHref = useLastExplore() ?? '/explore';

  const refresh = useCallback(async () => {
    const hold = await getHold(storeSlug, holdId);
    const clockOffsetMs = clockOffset(hold.now);
    const [known, checkout] = await Promise.all([
      loadedEvent.current ?? getHeldEvent(storeSlug, hold.eventId),
      hold.checkoutId ? getCheckout(storeSlug, hold.checkoutId) : null,
    ]);
    // That may be why the money goes back
    const event =
      checkout && checkout.refunds.length > 0 && !known.cancelled
        ? await getHeldEvent(storeSlug, hold.eventId)
        : known;
    loadedEvent.current = event;
    setOrder({ hold, checkout, event, clockOffsetMs });
  }, [storeSlug, holdId]);

  const state = order && checkoutState(order.hold, order.checkout, payment, order.event.cancelled);
  const bought = useMyTickets(state === CHECKOUT_STATE.CONFIRMED).data?.mine.tickets;
  const secondsLeft = order ? secondsUntil(order.hold.expiresAt, now) : 0;
  const settling = isSettling(state, secondsLeft);
  const polling = email !== undefined && (state === null || mayStillChange(state));
  useEffect(() => {
    if (!polling) {
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    let misses = 0;
    const wait = () => {
      if (misses > 0) {
        return RETRY_MS * (1 + Math.random());
      }
      return settling ? SETTLING_POLL_MS : IDLE_POLL_MS;
    };
    const poll = async () => {
      try {
        await refresh();
        misses = 0;
      } catch (failure) {
        // A missing hold will not appear later
        if (isRefusal(failure)) {
          setProblem(whyNoOrder(failure, email));
          return;
        }
        misses++;
      }
      if (stopped) {
        return;
      }
      setUnreachable(misses >= MISSES_TO_TELL);
      timer = setTimeout(() => void poll(), wait());
    };
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [polling, email, settling, refresh]);

  // What their other pages remember is from before this hold, or from before it was paid
  const forget = useForget();
  useEffect(forget, [forget, state]);

  const sawItOpen = useRef(false);
  const count = order
    ? order.hold.seats.length +
      order.hold.generalAdmission.reduce((sum, { quantity }) => sum + quantity, 0)
    : 0;
  const eventName = order?.event.name ?? '';
  useEffect(() => {
    switch (state) {
      case null:
        return;
      case CHECKOUT_STATE.READY:
      case CHECKOUT_STATE.PAYING:
      case CHECKOUT_STATE.CONFIRMING:
        sawItOpen.current = true;
        return;
      case CHECKOUT_STATE.CONFIRMED:
        withdraw(BUYING);
        // Not for whoever opens the page of an order they have had for days
        if (sawItOpen.current) {
          announceDone(BUYING, boughtSays(eventName, count), undefined);
        }
        sawItOpen.current = false;
        return;
      case CHECKOUT_STATE.EXPIRED:
      case CHECKOUT_STATE.REFUNDING:
      case CHECKOUT_STATE.CANCELLED:
        // The largest words on the page say it, and "no payment has reached us" may be wrong by now
        withdraw(BUYING);
    }
  }, [state, eventName, count]);

  if (!order || !state || !viewer) {
    return (
      <CheckoutLoading
        storeSlug={storeSlug}
        refused={problem}
        unknown={unknown}
        onAskWho={askWho}
        unreachable={unreachable}
      />
    );
  }
  const { hold, event } = order;
  const free = hold.totalMinor === 0;

  const attempt = async (action: () => Promise<void>) => {
    setProblem(null);
    withdraw(BUYING);
    try {
      await action();
    } catch (failure) {
      if ((failure as ApiError).code === HOLD_ERROR.EVENT_CANCELLED) {
        // Then the page says so in place of "Pay". If asking fails now, the next look brings it
        loadedEvent.current = null;
        refresh().catch(() => undefined);
      }
      setPayment(PAYMENT_WINDOW.CLOSED);
      setProblem(whyNotPaid(failure, free));
      announceFailed(BUYING, free ? boughtSays(event.name, count) : paySays, failure);
    }
  };

  const pay = () =>
    attempt(async () => {
      setPayment(PAYMENT_WINDOW.OPEN);
      if (free) {
        await claimHold(storeSlug, holdId);
        return refresh();
      }
      const checkout = await startCheckout(storeSlug, holdId);
      setOrder({ ...order, hold: { ...hold, checkoutId: checkout.id }, checkout });
      const { clientParams } = checkout;
      const outcome = await payWithRazorpay({
        keyId: clientParams?.keyId ?? '',
        orderId: clientParams?.orderId ?? '',
        storeName,
        description: event.name,
        email: viewer.email,
      });
      setPayment(
        outcome === PAYMENT_WINDOW_RESULT.PAID ? PAYMENT_WINDOW.PAID : PAYMENT_WINDOW.CLOSED,
      );
      if (outcome === PAYMENT_WINDOW_RESULT.PAID) {
        return;
      }
      if (outcome !== PAYMENT_WINDOW_RESULT.CLOSED) {
        throw new NoAnswer(true);
      }
      setProblem(LEFT_WINDOW);
      toastFailed(LEFT_WORDS, { mark: SIGN.ALERT, about: BUYING });
    });

  const release = () =>
    void letGo.run(
      () => releaseHold(storeSlug, holdId),
      letGoSays(event.name, count, event.status === EVENT_STATUS.ON_SALE),
      { leave: () => router.push(`/${storeSlug}/events/${event.id}`) },
    );

  // Until it is known which ticket is the new one, and if asking fails, all of this store's tickets are close enough
  const isNew = (ticket: MyTicket) =>
    (order.checkout?.bookingId
      ? ticket.bookingId === order.checkout.bookingId
      : ticket.event.id === event.id) && ticket.status === TICKET_STATUS.VALID;
  const ticket = bought?.find(isNew);

  const nameOf = (sectionId: string) =>
    event.sections.find((section) => section.id === sectionId)?.name ?? '';
  return (
    <CheckoutScreen
      storeSlug={storeSlug}
      storeName={storeName}
      event={event}
      inTurns={event.waitingRoom}
      lines={[
        ...hold.seats.map(({ section, row, number }) => ({ section, seat: { row, number } })),
        ...hold.generalAdmission.flatMap(({ sectionId, quantity }) =>
          standingLines(nameOf(sectionId), quantity),
        ),
      ]}
      totalMinor={hold.totalMinor + hold.bookingFeeMinor}
      bookingFeeMinor={hold.bookingFeeMinor}
      currency={hold.currency}
      secondsLeft={secondsLeft}
      state={state}
      refund={
        order.checkout?.refunds.find(({ reason }) => reason === REFUND_REASON.LATE_PAYMENT)
          ?.status ?? REFUND_STATUS.PENDING
      }
      started={hold.checkoutId !== null}
      problem={problem}
      unreachable={unreachable}
      release={{ busy: letGo.busy, error: letGo.error }}
      ticketHref={`/${storeSlug}/tickets${ticket ? `/${ticket.id}` : ''}`}
      exploreHref={exploreHref}
      onPay={() => void pay()}
      onRelease={release}
    />
  );
};
