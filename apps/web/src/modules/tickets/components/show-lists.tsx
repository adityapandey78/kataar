import { EventTickets } from '@/modules/tickets/components/event-tickets';
import type { ShowListProps } from '@/modules/tickets/types/components';

export const LaterShows = (props: ShowListProps) => {
  if (props.shows.length === 0) {
    return null;
  }
  return (
    <section>
      <h2 className="mb-7 text-2xl font-bold tracking-[-0.02em] lg:text-3xl">Also coming</h2>
      <div className="grid gap-x-10 gap-y-12 lg:grid-cols-2">
        <TicketsOfShows {...props} />
      </div>
    </section>
  );
};

export const PastShows = (props: ShowListProps) => {
  if (props.shows.length === 0) {
    return null;
  }
  return (
    <details className="fold border-y border-line py-2">
      <summary className="flex min-h-14 items-center justify-between gap-6">
        <h2 className="text-2xl font-bold tracking-[-0.02em]">Been and gone</h2>
        <span className="fold-mark font-bold underline underline-offset-4" />
      </summary>
      <div className="grid gap-x-10 gap-y-12 py-6 lg:grid-cols-2">
        <TicketsOfShows {...props} isPast />
      </div>
    </details>
  );
};

const TicketsOfShows = ({ shows, now, isPast, onReturned }: ShowListProps & { isPast?: boolean }) =>
  shows.map(({ store, event, tickets }) => (
    <EventTickets
      key={event.id}
      as="h3"
      storeSlug={store.slug}
      storeName={store.name}
      tickets={tickets}
      now={now}
      isPast={isPast}
      onReturned={onReturned}
    />
  ));
