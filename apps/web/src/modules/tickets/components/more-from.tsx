'use client';
import { useCallback } from 'react';
import { ShowCard } from '@/common/components/show-card';
import { useLoaded } from '@/common/hooks/use-loaded';
import type { MyTicket } from '@/common/services/my-tickets';
import { moreShows } from '@/modules/tickets/helpers/more-shows';
import { getStoreHome } from '@/modules/tickets/services/tickets-api';

/** What else a store they know has on. An extra: when it does not load, nobody is told. */
export function MoreFrom({ store: { name, slug }, without }: { store: MyTicket['store']; without: ReadonlySet<string> }) {
  const { data: home } = useLoaded(useCallback(() => getStoreHome(slug), [slug]));
  const others = moreShows(home?.events ?? [], without);
  if (!home || others.length === 0) return null;
  return (
    <section>
      <h2 className="mb-5 text-2xl font-bold tracking-[-0.02em] lg:mb-8 lg:text-3xl">More from {name}</h2>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-7">
        {others.map((event) => (
          <li key={event.id}>
            <ShowCard slug={slug} event={event} now={home.now} />
          </li>
        ))}
      </ul>
    </section>
  );
}
