'use client';
import { LoadError, LoadingOrError } from '@/common/components/waiting';
import { sortShows } from '@/common/helpers/my-shows';
import { useMyTickets } from '@/common/hooks/use-my-tickets';
import { useServerTime } from '@/common/hooks/use-server-time';
import { useSignedIn } from '@/common/hooks/use-signed-in';
import { BlankNextUp } from '@/modules/tickets/components/blank-next-up';
import { HeldSeats } from '@/modules/tickets/components/held-seats';
import { MoreFromStore } from '@/modules/tickets/components/more-from-store';
import { MyTicketsFrame } from '@/modules/tickets/components/my-tickets-frame';
import { NextUp } from '@/modules/tickets/components/next-up';
import { NothingComing } from '@/modules/tickets/components/nothing-coming';
import { PasskeyOffer } from '@/modules/tickets/components/passkey-offer';
import { RefundList } from '@/modules/tickets/components/refund-list';
import { LaterShows, PastShows } from '@/modules/tickets/components/show-lists';
import { WishedEvents } from '@/modules/tickets/components/wished-events';
import { pickStores } from '@/modules/tickets/helpers/more-shows';
import { isRecentRefund } from '@/modules/tickets/helpers/refund-text';
import type { TicketsOverviewProps } from '@/modules/tickets/types/pages';

export const MyTicketsPage = () => {
  const { viewer, error: signInError, refresh: retrySignIn } = useSignedIn(null);
  const { data, error: loadError, reload } = useMyTickets(viewer !== null);
  if (!data) {
    const error = signInError ?? loadError;
    return (
      <MyTicketsFrame>
        {/* Seen only with an error: once there is a next event, the page is about that */}
        <h1 className={error ? 'display mb-8 text-[clamp(3.75rem,10vw,9rem)]' : 'sr-only'}>
          My tickets
        </h1>
        <LoadingOrError
          what="your tickets"
          error={error}
          onRetry={signInError ? retrySignIn : reload}
          isMain
        >
          <BlankNextUp />
        </LoadingOrError>
      </MyTicketsFrame>
    );
  }
  return (
    <TicketsOverview
      email={viewer?.email ?? null}
      myTickets={data.mine}
      clockOffsetMs={data.offset}
      reloadError={loadError && <LoadError onRetry={reload}>{loadError}</LoadError>}
      onReload={reload}
    />
  );
};

const TicketsOverview = ({
  email,
  myTickets: { holds, tickets, refunds },
  clockOffsetMs,
  reloadError,
  onReload,
}: TicketsOverviewProps) => {
  const now = useServerTime(clockOffsetMs);
  const { coming, gone: pastShows } = sortShows(tickets, now);
  const [nextShow, ...laterShows] = coming;
  const isNothingComing = !nextShow && holds.length === 0;
  const comingEventIds = new Set(coming.map(({ event }) => event.id));

  return (
    <MyTicketsFrame nextEventId={nextShow?.event.id}>
      {!isNothingComing && <h1 className="sr-only">My tickets</h1>}
      <div className="grid gap-16 lg:gap-24">
        {reloadError}
        {holds.length > 0 && (
          <div className="grid gap-9">
            {holds.map((hold) => (
              <HeldSeats key={hold.id} hold={hold} now={now} />
            ))}
          </div>
        )}
        {nextShow && <NextUp show={nextShow} now={now} onReturned={onReload} />}
        {isNothingComing && <NothingComing hasPastShows={pastShows.length > 0} />}
        <PasskeyOffer />
        <LaterShows shows={laterShows} now={now} onReturned={onReload} />
        <RefundList refunds={refunds.filter((refund) => isRecentRefund(refund, now))} />
        {email && <WishedEvents email={email} />}
        {pickStores([...coming, ...pastShows]).map((store) => (
          <MoreFromStore key={store.slug} store={store} ownedEventIds={comingEventIds} />
        ))}
        <PastShows shows={pastShows} now={now} onReturned={onReload} />
      </div>
    </MyTicketsFrame>
  );
};
