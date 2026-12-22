'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PageStatus } from '@/common/components/page-status';
import { standingLines } from '@/common/helpers/standing-lines';
import { clockOffset, secondsUntil, useServerTime } from '@/common/hooks/use-server-time';
import { useSignedIn } from '@/common/hooks/use-signed-in';
import { ApiError, messageOf } from '@/common/services/api';
import type { EventDetails } from '@/common/types/event';
import { CheckoutScreen } from '@/modules/checkout/components/checkout-screen';
import { IDLE_POLL_MS, SETTLING_POLL_MS } from '@/modules/checkout/constants';
import { checkoutState, mayStillChange } from '@/modules/checkout/helpers/checkout-state';
import { claimHold, getCheckout, getHeldEvent, getHold, releaseHold, startCheckout } from '@/modules/checkout/services/checkout-api';
import { payWithRazorpay } from '@/modules/checkout/services/razorpay';
import type { Checkout, Hold } from '@/modules/checkout/types';

interface Order {
  hold: Hold;
  checkout: Checkout | null;
  event: EventDetails;
  clockOffsetMs: number;
}

export function CheckoutPage({ storeName, storeSlug, holdId }: { storeName: string; storeSlug: string; holdId: string }) {
  const router = useRouter();
  const viewer = useSignedIn(storeSlug);
  const [order, setOrder] = useState<Order | null>(null);
  const [windowOpen, setWindowOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedEvent = useRef<EventDetails>(null); // does not change during a checkout, so it is fetched once
  const now = useServerTime(order?.clockOffsetMs ?? 0);

  const signedIn = viewer !== null;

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

  const state = order && checkoutState(order.hold, order.checkout, windowOpen);
  const secondsLeft = order ? secondsUntil(order.hold.expiresAt, now) : 0;
  const settling = state === 'paying' || (state === 'ready' && secondsLeft === 0);
  const polling = signedIn && (state === null || mayStillChange(state));
  useEffect(() => {
    if (!polling) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const poll = async () => {
      try {
        await refresh();
      } catch (failure) {
        // A missing hold will not appear later. An outage, or too many requests, is worth another try.
        if (failure instanceof ApiError && failure.status < 500 && failure.status !== 429) {
          setError(messageOf(failure));
          return;
        }
      }
      if (!stopped) timer = setTimeout(() => void poll(), settling ? SETTLING_POLL_MS : IDLE_POLL_MS);
    };
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [polling, settling, refresh]);

  if (!order || !state || !viewer) return <PageStatus error={error} />;
  const { hold, event } = order;

  const attempt = async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
    } catch (failure) {
      setWindowOpen(false);
      setError(messageOf(failure));
    }
  };

  const pay = () =>
    attempt(async () => {
      setWindowOpen(true);
      if (hold.totalMinor === 0) {
        await claimHold(storeSlug, holdId);
        return refresh();
      }
      const { clientParams } = await startCheckout(storeSlug, holdId);
      const outcome = await payWithRazorpay({
        keyId: clientParams?.keyId ?? '',
        orderId: clientParams?.orderId ?? '',
        storeName,
        description: event.name,
        email: viewer.email,
      });
      if (outcome === 'closed') setWindowOpen(false);
    });

  const release = () =>
    attempt(async () => {
      await releaseHold(storeSlug, holdId);
      router.push(`/${storeSlug}/events/${event.id}`);
    });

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
      error={error}
      onPay={() => void pay()}
      onRelease={() => void release()}
    />
  );
}
