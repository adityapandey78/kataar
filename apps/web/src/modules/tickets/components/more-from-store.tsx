'use client';
import { PosterShelf } from '@/common/components/poster-shelf';
import { ShowCard } from '@/common/components/show-card';
import { useApiQuery } from '@/common/hooks/use-api-query';
import type { MyTicket } from '@/common/types/services';
import { pickMoreShows } from '@/modules/tickets/helpers/more-shows';
import { storeHomeQuery } from '@/modules/tickets/services/tickets-api';

/** An extra: when it does not load, nobody is told. */
export const MoreFromStore = ({
  store: { name, slug },
  ownedEventIds,
}: {
  store: MyTicket['store'];
  ownedEventIds: ReadonlySet<string>;
}) => {
  const { data: home } = useApiQuery(storeHomeQuery(slug));
  const events = pickMoreShows(home?.events ?? [], ownedEventIds);
  if (!home || events.length === 0) {
    return null;
  }
  return (
    <PosterShelf title={`More from ${name}`}>
      {events.map((event) => (
        <li key={event.id}>
          <ShowCard slug={slug} event={event} now={home.now} />
        </li>
      ))}
    </PosterShelf>
  );
};
