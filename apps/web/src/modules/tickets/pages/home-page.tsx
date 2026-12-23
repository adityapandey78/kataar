'use client';
import type { CSSProperties } from 'react';
import { ButtonLink } from '@/common/components/button';
import { Queue } from '@/common/components/queue';
import { LoadError } from '@/common/components/waiting';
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
import { PasskeyOffer } from '@/modules/tickets/components/passkey-offer';
import { howSoon, sortShows } from '@/common/helpers/my-shows';
import { stillMatters } from '@/modules/tickets/helpers/refund-words';

const MOST_STORES = 3;

/** Everything one person has bought, whichever store sold it. */
export function HomePage() {
  const signedIn = useSignedIn(null) !== null;
  const { data, error, reload } = useMyTickets(signedIn);
  if (!data) {
    return (
      <Frame>
        <h1 className="display text-[clamp(3.75rem,10vw,9rem)]">My tickets</h1>
        <output className="mt-8 block max-w-md">
          <Queue total={40} left={0} className="mb-8 text-mute" />
          {!error && <span className="sr-only">Loading</span>}
        </output>
        {error && <LoadError onRetry={reload}>{error}</LoadError>}
      </Frame>
    );
  }
  return <Home mine={data.mine} offset={data.offset} />;
}

function Home({ mine: { holds, tickets, refunds }, offset }: { mine: MyTickets; offset: number }) {
  const now = useServerTime(offset);
  const { coming, gone } = sortShows(tickets, now);
  const [next, ...later] = coming;
  const comingBack = refunds.filter((refund) => stillMatters(refund, now));
  const stores = [...new Map([...coming, ...gone].map(({ store }) => [store.slug, store])).values()].slice(0, MOST_STORES);
  const theirs = new Set(coming.map(({ event }) => event.id));

  return (
    <Frame glowOf={next?.event.id}>
      <h1 className={next || holds.length > 0 ? 'sr-only' : 'display text-[clamp(3.75rem,10vw,9rem)]'}>{tickets.length === 0 && holds.length === 0 ? 'No tickets yet' : 'My tickets'}</h1>
      <div className="grid gap-16 lg:gap-24">
        {holds.length > 0 && (
          <div className="grid gap-9">
            {holds.map((hold) => (
              <HeldSeats key={hold.id} hold={hold} now={now} />
            ))}
          </div>
        )}
        {next && <NextUp show={next} soon={howSoon(next.event.startsAt, now, next.event.timezone)} />}
        {!next && holds.length === 0 && <Nothing />}
        <PasskeyOffer />
        {later.length > 0 && (
          <section>
            <h2 className="mb-7 text-2xl font-bold tracking-[-0.02em] lg:text-3xl">Also coming</h2>
            <div className="grid gap-x-10 gap-y-12 lg:grid-cols-2">
              {later.map(({ store, event, tickets: theirTickets }) => (
                <EventTickets key={event.id} as="h3" storeSlug={store.slug} storeName={store.name} tickets={theirTickets} />
              ))}
            </div>
          </section>
        )}
        <MoneyBack refunds={comingBack} />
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
                <EventTickets key={event.id} gone as="h3" storeSlug={store.slug} storeName={store.name} tickets={theirTickets} />
              ))}
            </div>
          </details>
        )}
      </div>
    </Frame>
  );
}

function Nothing() {
  return (
    <div className="max-w-lg">
      <Queue total={40} left={0} className="mb-8 text-mute" />
      <p className="mb-8 text-lg text-mute">When you buy one, it lands here.</p>
      <ButtonLink href="/explore" tone="rani">
        Explore events
      </ButtonLink>
    </div>
  );
}

function Frame({ glowOf, children }: { glowOf?: string; children: React.ReactNode }) {
  return (
    <div className="ambient" style={{ '--glow': glowOf ? paletteFor(glowOf).ground : '#3a3340', '--glow-x': '72%' } as CSSProperties}>
      <div className="mx-auto max-w-[84rem] px-5 pt-26 lg:px-10 lg:pt-32">{children}</div>
    </div>
  );
}
