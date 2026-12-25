'use client';
import type { CSSProperties, ReactNode } from 'react';
import { ButtonLink } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { LoadError, Waiting } from '@/common/components/waiting';
import { BUTTON_TONE, EMPTY_REASON } from '@/common/constants/looks';
import { howSoon, sortShows } from '@/common/helpers/my-shows';
import { paletteFor } from '@/common/helpers/poster-seed';
import { useMyTickets } from '@/common/hooks/use-my-tickets';
import { useServerTime } from '@/common/hooks/use-server-time';
import { useSignedIn } from '@/common/hooks/use-signed-in';
import type { MyTickets } from '@/common/services/my-tickets';
import { EventTickets } from '@/modules/tickets/components/event-tickets';
import { HeldSeats } from '@/modules/tickets/components/held-seats';
import { MoneyBack } from '@/modules/tickets/components/money-back';
import { MoreFrom } from '@/modules/tickets/components/more-from';
import { NextUp } from '@/modules/tickets/components/next-up';
import { NoTickets } from '@/modules/tickets/components/no-tickets';
import { PasskeyOffer } from '@/modules/tickets/components/passkey-offer';
import { TicketsBlank } from '@/modules/tickets/components/tickets-blank';
import { WishedEvents } from '@/modules/tickets/components/wished-events';
import { stillMatters } from '@/modules/tickets/helpers/refund-words';

const MOST_STORES = 3;

/** Everything one person has bought, whichever store sold it. */
export const HomePage = () => {
  const me = useSignedIn(null);
  const { data, error, reload } = useMyTickets(me.viewer !== null);
  if (!data) {
    const problem = me.error ?? error;
    return (
      <Frame>
        {/* Only with an error: once there is a next event, the page is about that */}
        <h1 className={problem ? 'display mb-8 text-[clamp(3.75rem,10vw,9rem)]' : 'sr-only'}>
          My tickets
        </h1>
        <Waiting what="your tickets" error={problem} onRetry={me.error ? me.refresh : reload} lead>
          <TicketsBlank />
        </Waiting>
      </Frame>
    );
  }
  return (
    <Home
      email={me.viewer?.email ?? null}
      mine={data.mine}
      offset={data.offset}
      reload={reload}
      outdated={error && <LoadError onRetry={reload}>{error}</LoadError>}
    />
  );
};

interface Props {
  email: string | null;
  mine: MyTickets;
  offset: number;
  reload(): Promise<unknown>;
  /** Said above them when they could not be asked for again. */
  outdated: ReactNode;
}

const Home = ({ email, mine: { holds, tickets, refunds }, offset, reload, outdated }: Props) => {
  const now = useServerTime(offset);
  const { coming, gone } = sortShows(tickets, now);
  const [next, ...later] = coming;
  const comingBack = refunds.filter((refund) => stillMatters(refund, now));
  const stores = [
    ...new Map([...coming, ...gone].map(({ store }) => [store.slug, store])).values(),
  ].slice(0, MOST_STORES);
  const theirs = new Set(coming.map(({ event }) => event.id));

  return (
    <Frame glowOf={next?.event.id}>
      {(next || holds.length > 0) && <h1 className="sr-only">My tickets</h1>}
      <div className="grid gap-16 lg:gap-24">
        {outdated}
        {holds.length > 0 && (
          <div className="grid gap-9">
            {holds.map((hold) => (
              <HeldSeats key={hold.id} hold={hold} now={now} />
            ))}
          </div>
        )}
        {next && (
          <NextUp
            show={next}
            soon={howSoon(next.event.startsAt, now, next.event.timezone)}
            now={now}
            onReturned={reload}
          />
        )}
        {!next && holds.length === 0 && <Nothing before={gone.length > 0} />}
        <PasskeyOffer />
        {later.length > 0 && (
          <section>
            <h2 className="mb-7 text-2xl font-bold tracking-[-0.02em] lg:text-3xl">Also coming</h2>
            <div className="grid gap-x-10 gap-y-12 lg:grid-cols-2">
              {later.map(({ store, event, tickets: theirTickets }) => (
                <EventTickets
                  key={event.id}
                  as="h3"
                  storeSlug={store.slug}
                  storeName={store.name}
                  tickets={theirTickets}
                  now={now}
                  onReturned={reload}
                />
              ))}
            </div>
          </section>
        )}
        <MoneyBack refunds={comingBack} />
        {email && <WishedEvents email={email} />}
        {stores.map((store) => (
          <MoreFrom key={store.slug} store={store} without={theirs} />
        ))}
        {gone.length > 0 && (
          <details className="fold border-y border-line py-2">
            <summary className="flex min-h-14 items-center justify-between gap-6">
              <h2 className="text-2xl font-bold tracking-[-0.02em]">Been and gone</h2>
              <span className="fold-mark font-bold underline underline-offset-4" />
            </summary>
            <div className="grid gap-x-10 gap-y-12 py-6 lg:grid-cols-2">
              {gone.map(({ store, event, tickets: theirTickets }) => (
                <EventTickets
                  key={event.id}
                  gone
                  as="h3"
                  storeSlug={store.slug}
                  storeName={store.name}
                  tickets={theirTickets}
                  now={now}
                  onReturned={reload}
                />
              ))}
            </div>
          </details>
        )}
      </div>
    </Frame>
  );
};

const Nothing = ({ before }: { before: boolean }) => {
  const explore = (
    <ButtonLink href="/explore" tone={BUTTON_TONE.PRIMARY}>
      Explore events
    </ButtonLink>
  );
  if (before) {
    return (
      <Empty as="h1" line={EMPTY_REASON.NOTHING_YET} title="Nothing coming up" action={explore}>
        What you had before is further down. Ready for the next one?
      </Empty>
    );
  }
  return (
    <NoTickets title="No tickets yet" action={explore}>
      Nothing in your pocket so far. When you buy a ticket, it lands here with its entry code.
    </NoTickets>
  );
};

const Frame = ({ glowOf, children }: { glowOf?: string; children: ReactNode }) => {
  return (
    <div
      className="ambient"
      style={
        {
          '--glow': glowOf ? paletteFor(glowOf).ground : '#3a3340',
          '--glow-x': '72%',
        } as CSSProperties
      }
    >
      <div className="mx-auto max-w-[84rem] px-5 pt-26 lg:px-10 lg:pt-32">{children}</div>
    </div>
  );
};
