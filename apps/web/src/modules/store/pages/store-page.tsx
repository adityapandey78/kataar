import { ButtonLink } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { EventGlow } from '@/common/components/event-glow';
import { LeadEvent } from '@/common/components/lead-event';
import { BlankPoster } from '@/common/components/poster';
import { PosterShelf } from '@/common/components/poster-shelf';
import { ShowCard } from '@/common/components/show-card';
import { EMPTY_SIZE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import type { ListedEvent } from '@/common/types/event';
import { arrangeShelves } from '@/modules/store/helpers/shelves';
import type { Store } from '@/modules/store/types/store';

export const StorePage = ({ store }: { store: Store }) => {
  const { lead, more, closed } = arrangeShelves(store.events);
  return (
    <EventGlow eventId={lead?.id} x="70%">
      <div className="mx-auto max-w-[84rem] px-5 pt-22 lg:px-10 lg:pt-28">
        <h1 className="sr-only">{store.name}</h1>
        {lead ? (
          <LeadEvent slug={store.slug} event={lead} now={store.now} />
        ) : (
          <NothingOnSale storeName={store.name} />
        )}
        <Shelf title="More on sale" slug={store.slug} events={more} now={store.now} />
        <Shelf title="Sales closed" slug={store.slug} events={closed} now={store.now} />
      </div>
    </EventGlow>
  );
};

const Shelf = ({
  title,
  slug,
  events,
  now,
}: {
  title: string;
  slug: string;
  events: ListedEvent[];
  now: string;
}) => {
  if (events.length === 0) {
    return null;
  }
  // Four to a row would leave one alone on the last
  const isFiveToRow = events.length > 1 && events.length % 4 === 1;
  return (
    <PosterShelf
      title={title}
      className="mt-16 lg:mt-28"
      gridClassName={`lg:gap-y-12 ${isFiveToRow ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}
    >
      {events.map((event) => (
        <li key={event.id}>
          <ShowCard slug={slug} event={event} now={now} />
        </li>
      ))}
    </PosterShelf>
  );
};

const NothingOnSale = ({ storeName }: { storeName: string }) => (
  <div className="pt-10 lg:pt-16">
    <Empty
      title="Nothing on sale right now"
      size={EMPTY_SIZE.PAGE}
      action={<ButtonLink href={ROUTE.EXPLORE}>See what else is on</ButtonLink>}
      picture={<BlankPoster className="aspect-[4/5]" />}
    >
      When {storeName} adds an event, it shows up here.
    </Empty>
  </div>
);
