import Link from 'next/link';
import type { CSSProperties } from 'react';
import { Headline } from '@/components/ui/headline';
import { Poster } from '@/components/ui/poster';
import { paletteFor } from '@/components/ui/poster-seed';
import { Queue } from '@/components/ui/queue';
import { eventDate, formatDay, formatDayTime, formatFrom, formatPrice } from '@/lib/format';
import type { EventSummary } from '@/lib/types';
import type { StoreScreenProps } from './props';

export function StoreScreen({ store }: StoreScreenProps) {
  const onSale = store.events.filter((event) => event.status === 'on_sale');
  const closed = store.events.filter((event) => event.status === 'closed');
  const [lead, ...rest] = onSale;

  return (
    <div className="ambient" style={{ '--glow': lead ? paletteFor(lead.id).ground : '#3a3340', '--glow-x': '70%' } as CSSProperties}>
      <div className="mx-auto max-w-[84rem] px-5 pt-22 lg:px-10 lg:pt-28">
        <h1 className="sr-only">{store.name}</h1>
        {lead ? <Lead slug={store.slug} event={lead} /> : <NothingOnSale storeName={store.name} />}
        <Shelf title="More on sale" slug={store.slug} events={rest} />
        <Shelf title="Sales closed" slug={store.slug} events={closed} />
      </div>
    </div>
  );
}

function Lead({ slug, event }: { slug: string; event: EventSummary }) {
  const { weekday, day, month, time } = eventDate(event.startsAt, event.venue.timezone);
  return (
    <Link href={`/${slug}/events/${event.id}`} className="poster-link group grid items-end gap-6 lg:grid-cols-[minmax(0,1fr)_29rem] lg:gap-14">
      <Poster seed={event.id} name={event.name} className="aspect-[4/5] w-full lg:order-2" />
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
              <span className="text-mute">
                {weekday}, {time}
              </span>
              <br />
              <span className="text-mute">{event.venue.name}</span>
            </span>
          </p>
          <span className="btn max-lg:hidden" data-tone="rani">
            {invitation(event)}
          </span>
        </div>
        <span className="btn mt-5 w-full lg:hidden" data-tone="rani">
          {invitation(event)}
        </span>
      </div>
    </Link>
  );
}

const invitation = ({ cheapest }: EventSummary) => (cheapest.priceMinor === 0 ? 'Get free tickets' : `Tickets from ${formatPrice(cheapest.priceMinor, cheapest.currency)}`);

function Shelf({ title, slug, events }: { title: string; slug: string; events: EventSummary[] }) {
  if (events.length === 0) return null;
  // Five to a row when four would leave one alone on the last
  const wide = events.length > 1 && events.length % 4 === 1;
  return (
    <section className="mt-16 lg:mt-28">
      <h2 className="mb-5 text-2xl font-bold tracking-[-0.02em] lg:mb-8 lg:text-3xl">{title}</h2>
      <ul className={`grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:gap-x-7 lg:gap-y-12 ${wide ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
        {events.map((event) => (
          <li key={event.id}>
            <Card slug={slug} event={event} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Card({ slug, event }: { slug: string; event: EventSummary }) {
  const { timezone, name } = event.venue;
  return (
    <Link href={`/${slug}/events/${event.id}`} className="poster-link block">
      <Poster seed={event.id} name={event.name} className={`aspect-[4/5] ${event.status === 'closed' ? 'opacity-55 grayscale' : ''}`} />
      <h3 className="mt-4 leading-tight font-bold text-balance lg:text-lg">{event.name}</h3>
      <p className="mt-1 text-[0.9375rem] leading-snug text-mute">
        <span className="lg:hidden">{formatDay(event.startsAt, timezone)}</span>
        <span className="max-lg:hidden">{formatDayTime(event.startsAt, timezone)}</span>
        <br />
        {name}
      </p>
      {event.status === 'on_sale' && <p className="figures mt-2 font-bold">{formatFrom(event.cheapest)}</p>}
    </Link>
  );
}

function NothingOnSale({ storeName }: { storeName: string }) {
  return (
    <div className="py-20 lg:py-36">
      <Queue total={40} left={0} className="mb-8 max-w-lg text-mute" />
      <p className="display max-w-4xl text-[clamp(3rem,9vw,8rem)]">No queue yet</p>
      <p className="mt-6 max-w-md text-lg text-mute">{storeName} has nothing on sale right now. New events will show up here.</p>
    </div>
  );
}
