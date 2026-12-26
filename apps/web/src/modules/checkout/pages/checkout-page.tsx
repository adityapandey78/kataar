'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { EVENT_STATUS } from '@kataar/shared';
import { ROUTE } from '@/common/constants/routes';
import { useAction } from '@/common/hooks/use-action';
import { useClearPrivateQueries } from '@/common/hooks/use-api-query';
import { useLastExplore } from '@/common/hooks/use-last-explore';
import { useMyTickets } from '@/common/hooks/use-my-tickets';
import { useSignedIn } from '@/common/hooks/use-signed-in';
import { CheckoutLoading } from '@/modules/checkout/components/checkout-loading';
import { CheckoutScreen } from '@/modules/checkout/components/checkout-screen';
import { CHECKOUT_STATE } from '@/modules/checkout/constants/checkout';
import { releaseMessages } from '@/modules/checkout/helpers/checkout-messages';
import {
  countTickets,
  findNewTicket,
  lateRefundStatus,
  listTickets,
} from '@/modules/checkout/helpers/order';
import { useCheckoutOrder } from '@/modules/checkout/hooks/use-checkout-order';
import { usePurchaseToasts } from '@/modules/checkout/hooks/use-purchase-toasts';
import { releaseHold } from '@/modules/checkout/services/checkout-api';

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
  const { viewer, error: signInError, refresh: retrySignIn } = useSignedIn(storeSlug);
  const exploreHref = useLastExplore() ?? ROUTE.EXPLORE;
  const releaseAction = useAction();

  const { order, state, secondsLeft, problem, isUnreachable, pay } = useCheckoutOrder(
    storeSlug,
    holdId,
    viewer?.email,
  );
  const ticketCount = order ? countTickets(order.hold) : 0;
  const myTickets = useMyTickets(state === CHECKOUT_STATE.CONFIRMED).data?.mine.tickets;

  // What their other pages remember is from before this hold, or from before it was paid
  const clearPrivateQueries = useClearPrivateQueries();
  useEffect(clearPrivateQueries, [clearPrivateQueries, state]);
  usePurchaseToasts(state, order?.event.name ?? '', ticketCount);

  if (!order || !state || !viewer) {
    return (
      <CheckoutLoading
        storeSlug={storeSlug}
        orderProblem={problem}
        signInError={signInError}
        onRetrySignIn={retrySignIn}
        isUnreachable={isUnreachable}
      />
    );
  }
  const { hold, event } = order;
  const newTicket = findNewTicket(myTickets, order);

  const release = () =>
    void releaseAction.run(
      () => releaseHold(storeSlug, holdId),
      releaseMessages(event.name, ticketCount, event.status === EVENT_STATUS.ON_SALE),
      { navigate: () => router.push(`/${storeSlug}/events/${event.id}`) },
    );

  return (
    <CheckoutScreen
      storeSlug={storeSlug}
      storeName={storeName}
      event={event}
      hasWaitingRoom={event.waitingRoom}
      tickets={listTickets(order)}
      totalMinor={hold.totalMinor + hold.bookingFeeMinor}
      bookingFeeMinor={hold.bookingFeeMinor}
      currency={hold.currency}
      secondsLeft={secondsLeft}
      state={state}
      refundStatus={lateRefundStatus(order)}
      hasStartedPayment={hold.checkoutId !== null}
      problem={problem}
      isUnreachable={isUnreachable}
      release={{ busy: releaseAction.busy, error: releaseAction.error }}
      ticketHref={`/${storeSlug}/tickets${newTicket ? `/${newTicket.id}` : ''}`}
      exploreHref={exploreHref}
      onPay={() => void pay(order, storeName, viewer.email)}
      onRelease={release}
    />
  );
};
