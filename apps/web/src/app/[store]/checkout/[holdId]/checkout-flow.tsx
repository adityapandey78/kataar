'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckoutScreen } from '@/components/screens/checkout-screen';
import { api, ApiError, messageOf } from '@/lib/api';
import { checkoutState, mayStillChange } from '@/lib/checkout-state';
import { payWithRazorpay } from '@/lib/razorpay';
import { standingLines } from '@/lib/selection';
import { clockOffset, secondsUntil, useServerTime } from '@/lib/server-clock';
import type { Checkout, EventDetails, Hold } from '@/lib/types';
import { useSignedIn } from '@/lib/use-signed-in';
import { PageStatus } from '../../page-status';

/** While a payment settles or the time has just run out, the answer is about to change. Otherwise only another tab can change it. */
const SETTLING_POLL_MS = 2_000;
const IDLE_POLL_MS = 15_000;

interface Order {
  hold: Hold;
  checkout: Checkout | null;
  event: EventDetails;
  clockOffsetMs: number;
}

export function CheckoutFlow({ storeName, storeSlug, holdId }: { storeName: string; storeSlug: string; holdId: string }) {
  const router = useRouter();
  const viewer = useSignedIn(storeSlug);
  const [order, setOrder] = useState<Order | null>(null);
  const [windowOpen, setWindowOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedEvent = useRef<EventDetails>(null); // does not change during a checkout, so it is fetched once
  const now = useServerTime(order?.clockOffsetMs ?? 0);

  const storePath = `/v1/store/${storeSlug}`;
  const holdPath = `${storePath}/holds/${holdId}`;
  const signedIn = viewer !== null;

  const refresh = useCallback(async () => {
    const hold = await api<Hold>('GET', holdPath);
    const clockOffsetMs = clockOffset(hold.now);
    const [event, checkout] = await Promise.all([
      loadedEvent.current ?? api<EventDetails>('GET', `${storePath}/events/${hold.eventId}`),
      hold.checkoutId ? api<Checkout>('GET', `${storePath}/checkouts/${hold.checkoutId}`) : null,
    ]);
    loadedEvent.current = event;
    setOrder({ hold, checkout, event, clockOffsetMs });
  }, [holdPath, storePath]);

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
        await api('POST', `${holdPath}/claim`);
        return refresh();
      }
      const { clientParams } = await api<Checkout>('POST', `${holdPath}/checkout`, { provider: 'razorpay' });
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
      await api('DELETE', holdPath);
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
