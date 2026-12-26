'use client';
import { useEffect, useRef, useState } from 'react';
import { PAID_BY, type PaidBy, PERMISSION } from '@kataar/shared';
import { EventTimes } from '@/common/components/event-times';
import { Headline } from '@/common/components/headline';
import { Missing } from '@/common/components/missing';
import { NoAccess } from '@/common/components/no-access';
import { Notice } from '@/common/components/notice';
import { Page } from '@/common/components/page';
import { BlankRows } from '@/common/components/panel';
import { BackLink } from '@/common/components/text-button';
import { LoadingOrError } from '@/common/components/waiting';
import { ROUTE } from '@/common/constants/routes';
import { isFocusLost } from '@/common/helpers/focus';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import type { EventDetails } from '@/common/types/event';
import { CounterPlaces } from '@/modules/event/components/counter-places';
import { PaymentForm } from '@/modules/event/components/payment-form';
import { RecentSales } from '@/modules/event/components/recent-sales';
import { useCounterPlaces } from '@/modules/event/hooks/use-counter-places';
import { doorSaleQuery } from '@/modules/event/services/box-office-api';
import type { CounterProps } from '@/modules/event/types/components';
import type { HeldTickets } from '@/modules/event/types/helpers';
import type { CompletedSale } from '@/modules/event/types/pages';

const MAX_RECENT_SALES = 5;

export const SellPage = ({ eventId }: { eventId: string }) => {
  const { can } = useAccount();
  return can(PERMISSION.SALE_OPERATE) ? (
    <CounterLoader eventId={eventId} />
  ) : (
    <NoAccess cannot="sell at the box office" />
  );
};

const CounterLoader = ({ eventId }: { eventId: string }) => {
  const { slug } = useAccount().active;
  // An old price must not be taken at the door, nor may a sale that was closed look open
  const { data, error, reload } = useApiQuery(doorSaleQuery(slug, eventId), { skipCache: true });
  if (data) {
    const { event, onSale } = data;
    return (
      <Counter
        key={event.id}
        storeSlug={slug}
        event={event}
        cannotSellReason={onSale && !event.stopped ? null : explainNoSale(event)}
        onPricesChanged={reload}
      />
    );
  }
  return (
    <Page>
      {data === null ? (
        <Missing what="event" href={ROUTE.BOX_OFFICE}>
          Box office
        </Missing>
      ) : (
        <LoadingOrError what="this event" error={error} onRetry={reload} isMain>
          <BlankRows rows={3} />
        </LoadingOrError>
      )}
    </Page>
  );
};

const explainNoSale = ({ cancelled, stopped }: EventDetails): string => {
  if (cancelled) {
    return 'This event is cancelled.';
  }
  if (stopped) {
    return 'Kataar has stopped its sales. The reason is on its page.';
  }
  return "Its sales are closed, also at the door. Open them again on the event's page.";
};

const Counter = (props: CounterProps) => {
  const { storeSlug, event: loadedEvent, cannotSellReason, onPricesChanged } = props;
  const [held, setHeld] = useState<HeldTickets | null>(null);
  const [sales, setSales] = useState<CompletedSale[]>([]);
  const [lastPaymentMethod, setLastPaymentMethod] = useState<PaidBy>(PAID_BY.CASH);
  const places = useCounterPlaces({
    storeSlug,
    event: loadedEvent,
    onHeld: setHeld,
    onPricesChanged,
  });
  const { event, busy } = places;

  const startNextSale = () => {
    setHeld(null);
    places.startOver();
  };
  const handleSold = (sale: HeldTickets, paidBy: PaidBy) => {
    setLastPaymentMethod(paidBy);
    setSales([{ ...sale, paidBy }, ...sales].slice(0, MAX_RECENT_SALES));
    startNextSale();
  };
  const markCancelled = (saleId: string) =>
    setSales((current) =>
      current.map((sale) => (sale.id === saleId ? { ...sale, isCancelled: true } : sale)),
    );

  const holdButton = useRef<HTMLButtonElement>(null);
  // A button that is busy or gone lets go of the keyboard. It comes back to where the next press belongs
  useEffect(() => {
    if (!busy && !held && isFocusLost()) {
      holdButton.current?.focus({ preventScroll: true });
    }
  }, [busy, held]);

  return (
    <Page showId={event.id}>
      <BackLink href={ROUTE.BOX_OFFICE} className="-mt-4 mb-4">
        Box office
      </BackLink>
      <Headline max={18}>{event.name}</Headline>
      <p className="mt-4 text-lg text-mute">
        <EventTimes event={event} timezone={event.venue.timezone} />
      </p>
      <div className="mt-10 grid items-start gap-x-20 gap-y-14 lg:grid-cols-[minmax(0,1fr)_25rem]">
        {cannotSellReason && <Notice title="Nothing can be sold now" text={cannotSellReason} />}
        {cannotSellReason === null && held && (
          <PaymentForm
            held={held}
            timezone={event.venue.timezone}
            lastPaymentMethod={lastPaymentMethod}
            onSold={(paidBy) => handleSold(held, paidBy)}
            onReleased={startNextSale}
            onExpired={(reason) => {
              startNextSale();
              places.setNotice(reason);
            }}
          />
        )}
        {cannotSellReason === null && !held && (
          <CounterPlaces places={places} holdButtonRef={holdButton} />
        )}
        {sales.length > 0 && (
          <RecentSales eventId={event.id} sales={sales} onCancelled={markCancelled} />
        )}
      </div>
    </Page>
  );
};
