'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { standingLines } from '@/common/helpers/standing-lines';
import { useAction } from '@/common/hooks/use-action';
import { useLastExplore } from '@/common/hooks/use-last-explore';
import { useMyTickets } from '@/common/hooks/use-my-tickets';
import { clockOffset, secondsUntil, useServerTime } from '@/common/hooks/use-server-time';
import { useSignedIn } from '@/common/hooks/use-signed-in';
import { isRefusal, messageOf } from '@/common/services/api';
import type { MyTicket } from '@/common/services/my-tickets';
import type { EventDetails } from '@/common/types/event';
import { CheckoutLoading } from '@/modules/checkout/components/checkout-loading';
import { CheckoutScreen } from '@/modules/checkout/components/checkout-screen';
import { IDLE_POLL_MS, MISSES_TO_TELL, RETRY_MS, SETTLING_POLL_MS } from '@/modules/checkout/constants';
import { checkoutState, isSettling, mayStillChange } from '@/modules/checkout/helpers/checkout-state';
import { claimHold, getCheckout, getHeldEvent, getHold, releaseHold, startCheckout } from '@/modules/checkout/services/checkout-api';
import { payWithRazorpay } from '@/modules/checkout/services/razorpay';
import type { Checkout, Hold, PaymentWindow } from '@/modules/checkout/types';

const NO_WINDOW = 'The payment window did not open. Nothing was charged. Check your connection and try again.';
const LEFT_WINDOW = 'The payment window is closed, and no payment has reached us. If money left your account, wait here and do not pay again.';

interface Order {
  hold: Hold;
  checkout: Checkout | null;
  event: EventDetails;
  clockOffsetMs: number;
}

export function CheckoutPage({ storeName, storeSlug, holdId }: { storeName: string; storeSlug: string; holdId: string }) {
  const router = useRouter();
  const { viewer, error: unknown, refresh: askWho } = useSignedIn(storeSlug);
  const [order, setOrder] = useState<Order | null>(null);
  const [payment, setPayment] = useState<PaymentWindow>('closed');
  const [unreachable, setUnreachable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const letGo = useAction();
  const loadedEvent = useRef<EventDetails>(null); // does not change during a checkout, so it is fetched once
  const now = useServerTime(order?.clockOffsetMs ?? 0);

  const signedIn = viewer !== null;
  const exploreHref = useLastExplore() ?? '/explore';

  const refresh = useCallback(async () => {
    const hold = await getHold(storeSlug, holdId);
    const clockOffsetMs = clockOffset(hold.now);
    const [event, checkout] = await Promise.all([
      loadedEvent.current ?? getHeldEvent(storeSlug, hold.eventId),
      hold.checkoutId ? getCheckout(storeSlug, hold.checkoutId) : null,
    ]);
    loadedEvent.current = event;
    setOrder({ hold, checkout, event, clockOffsetMs });
  }, [storeSlug, holdId]);

  const state = order && checkoutState(order.hold, order.checkout, payment);
  const bought = useMyTickets(state === 'confirmed').data?.mine.tickets;
  const secondsLeft = order ? secondsUntil(order.hold.expiresAt, now) : 0;
  const settling = isSettling(state, secondsLeft);
  const polling = signedIn && (state === null || mayStillChange(state));
  useEffect(() => {
    if (!polling) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    let misses = 0;
    const wait = () => {
      if (misses > 0) return RETRY_MS * (1 + Math.random());
      return settling ? SETTLING_POLL_MS : IDLE_POLL_MS;
    };
    const poll = async () => {
      try {
        await refresh();
        misses = 0;
      } catch (failure) {
        // A missing hold will not appear later
        if (isRefusal(failure)) {
          setError(messageOf(failure));
          return;
        }
        misses++;
      }
      if (stopped) return;
      setUnreachable(misses >= MISSES_TO_TELL);
      timer = setTimeout(() => void poll(), wait());
    };
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [polling, settling, refresh]);

  if (!order || !state || !viewer) return <CheckoutLoading storeSlug={storeSlug} refused={error} unknown={unknown} onAskWho={askWho} unreachable={unreachable} />;
  const { hold, event } = order;

  const attempt = async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
    } catch (failure) {
      setPayment('closed');
      setError(messageOf(failure));
    }
  };

  const pay = () =>
    attempt(async () => {
      setPayment('open');
      if (hold.totalMinor === 0) {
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
      setPayment(outcome === 'paid' ? 'paid' : 'closed');
      if (outcome !== 'paid') setError(outcome === 'closed' ? LEFT_WINDOW : NO_WINDOW);
    });

  const release = () =>
    void letGo.run(async () => {
      await releaseHold(storeSlug, holdId);
      router.push(`/${storeSlug}/events/${event.id}`);
      await new Promise(() => undefined); // the question stays, busy, until the page changes
    });

  // Until it is known which ticket is the new one, and if asking fails, all of this store's tickets are close enough
  const isNew = (ticket: MyTicket) => (order.checkout?.bookingId ? ticket.bookingId === order.checkout.bookingId : ticket.event.id === event.id) && ticket.status === 'valid';
  const ticket = bought?.find(isNew);

  const nameOf = (sectionId: string) => event.sections.find((section) => section.id === sectionId)?.name ?? '';
  return (
    <CheckoutScreen
      storeSlug={storeSlug}
      event={event}
      lines={[
        ...hold.seats.map(({ section, row, number }) => ({ section, seat: { row, number } })),
        ...hold.generalAdmission.flatMap(({ sectionId, quantity }) => standingLines(nameOf(sectionId), quantity)),
      ]}
      totalMinor={hold.totalMinor}
      currency={hold.currency}
      secondsLeft={secondsLeft}
      state={state}
      refund={order.checkout?.refunds.find(({ reason }) => reason === 'late_payment')?.status ?? 'pending'}
      started={hold.checkoutId !== null}
      error={error}
      unreachable={unreachable}
      release={{ busy: letGo.busy, error: letGo.error }}
      ticketHref={`/${storeSlug}/tickets${ticket ? `/${ticket.id}` : ''}`}
      exploreHref={exploreHref}
      onPay={() => void pay()}
      onRelease={release}
    />
  );
}
