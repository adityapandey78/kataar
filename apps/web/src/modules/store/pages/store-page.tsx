import Link from 'next/link';
import type { CSSProperties } from 'react';
import { ButtonLink } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { Headline } from '@/common/components/headline';
import { BlankPoster, Poster } from '@/common/components/poster';
import { ShowCard } from '@/common/components/show-card';
import { largeDate } from '@/common/helpers/event-days';
import { paletteFor } from '@/common/helpers/poster-seed';
import type { ListedEvent } from '@/common/types/event';
import { invitation, shelvesOf } from '@/modules/store/helpers/shelves';
import type { Store } from '@/modules/store/types';

export function StorePage({ store }: { store: Store }) {
  const { lead, more, closed } = shelvesOf(store.events);

  return (
    <div className="ambient" style={{ '--glow': lead ? paletteFor(lead.id).ground : '#3a3340', '--glow-x': '70%' } as CSSProperties}>
      <div className="mx-auto max-w-[84rem] px-5 pt-22 lg:px-10 lg:pt-28">
        <h1 className="sr-only">{store.name}</h1>
        {lead ? <Lead slug={store.slug} event={lead} now={store.now} /> : <NothingOnSale storeName={store.name} />}
        <Shelf title="More on sale" slug={store.slug} events={more} now={store.now} />
        <Shelf title="Sales closed" slug={store.slug} events={closed} now={store.now} />
      </div>
    </div>
  );
}

function Lead({ slug, event, now }: { slug: string; event: ListedEvent; now: string }) {
  const { day, month, line } = largeDate(event, event.venue.timezone, now);
  const soldOut = event.left === 'none';
  const tone = soldOut ? undefined : 'rani';
  return (
    <Link href={`/${slug}/events/${event.id}`} className="poster-link group grid items-end gap-6 lg:grid-cols-[minmax(0,1fr)_29rem] lg:gap-14">
      <Poster seed={event.id} name={event.name} picture={event.poster} className={`aspect-[4/5] w-full lg:order-2 ${soldOut ? 'opacity-55 grayscale' : ''}`} />
      <div className="lg:pb-2">
        <Headline as="h2" className="max-lg:sr-only">
          {event.name}
        </Headline>
        <div className="flex items-end justify-between gap-5 lg:mt-12 lg:justify-start lg:gap-12">
          <p className="flex items-center gap-3.5">
            <span className="display text-[3.5rem] lg:text-[4.5rem]">{day}</span>
            <span className="leading-tight font-semibold">
              {month}
              <br />
              <span className="text-mute">{line}</span>
              <br />
              <span className="text-mute">{event.venue.name}</span>
            </span>
          </p>
          <span className="btn max-lg:hidden" data-tone={tone}>
            {invitation(event)}
          </span>
        </div>
        <span className="btn mt-5 w-full lg:hidden" data-tone={tone}>
          {invitation(event)}
        </span>
      </div>
    </Link>
  );
}

function Shelf({ title, slug, events, now }: { title: string; slug: string; events: ListedEvent[]; now: string }) {
  if (events.length === 0) return null;
  // Five to a row when four would leave one alone on the last
  const wide = events.length > 1 && events.length % 4 === 1;
  return (
    <section className="mt-16 lg:mt-28">
      <h2 className="mb-5 text-2xl font-bold tracking-[-0.02em] lg:mb-8 lg:text-3xl">{title}</h2>
      <ul className={`grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:gap-x-7 lg:gap-y-12 ${wide ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
        {events.map((event) => (
          <li key={event.id}>
            <ShowCard slug={slug} event={event} now={now} />
          </li>
        ))}
      </ul>
    </section>
  );
}

const NothingOnSale = ({ storeName }: { storeName: string }) => (
  <div className="pt-10 lg:pt-16">
    <Empty title="Nothing on sale right now" size="page" action={<ButtonLink href="/explore">See what else is on</ButtonLink>} picture={<BlankPoster className="aspect-[4/5]" />}>
      When {storeName} adds an event, it shows up here.
    </Empty>
  </div>
);
