import Link from 'next/link';
import { BlankPoster, Poster } from '@/common/components/poster';
import { Strokes } from '@/common/components/strokes';
import { labelOf } from '@/common/helpers/event-label';
import { eventDays } from '@/common/helpers/event-days';
import { formatDateTime, formatFrom } from '@/common/helpers/format';
import { paletteFor } from '@/common/helpers/poster-seed';
import type { ListedEvent } from '@/common/types/event';

interface Props {
  slug: string;
  event: ListedEvent;
  /** By the server's clock, from the answer the event came in. */
  now: string;
  /** Where events of several stores stand together. */
  storeName?: string;
}

/** An event as a store or Explore sells it: its poster, when, where and from what price. */
export function ShowCard({ slug, event, now, storeName }: Props) {
  const { timezone, name, city } = event.venue;
  const grey = event.status === 'closed' || event.left === 'none';
  const { dark, paper } = paletteFor(event.id);
  return (
    <Link href={`/${slug}/events/${event.id}`} className="poster-link block">
      <Poster seed={event.id} name={event.name} picture={event.poster} className={`aspect-[4/5] ${grey ? 'opacity-55 grayscale' : ''}`} />
      <p className="label mt-3.5 inline-block rounded-[3px] px-1.5 pt-1 pb-0.5" style={grey ? { background: 'var(--color-lifted)' } : { background: paper, color: dark }}>
        {labelOf(event)}
      </p>
      <h3 className="mt-2 line-clamp-2 leading-tight font-bold text-balance lg:text-lg">{event.name}</h3>
      <p className="mt-1 text-[0.9375rem] leading-snug text-mute">
        {eventDays(event, timezone, now)}
        <br />
        {city ? `${name}, ${city}` : name}
      </p>
      {event.status === 'on_sale' && <Price {...event} />}
      {storeName && <p className="mt-1 text-[0.9375rem] leading-snug text-faint">by {storeName}</p>}
    </Link>
  );
}

function Price({ cheapest, left, salesOpenAt, venue }: ListedEvent) {
  if (left === 'none') return <p className="mt-2 font-bold text-mute">Sold out</p>;
  return (
    <p className="figures mt-2 flex flex-wrap gap-x-3 font-bold">
      {formatFrom(cheapest)}
      {salesOpenAt && <span>Opens {formatDateTime(salesOpenAt, venue.timezone)}</span>}
      {left === 'few' && !salesOpenAt && <span className="text-alert">Few left</span>}
    </p>
  );
}

/** The same card before its event is known. Each line has the height it will have. */
export const BlankShowCard = ({ title, venue }: { title: string; venue: string }) => (
  <>
    <BlankPoster className="aspect-[4/5]" />
    <p className="label mt-3.5 inline-block pt-1 pb-0.5">
      <Strokes w="12ch" />
    </p>
    <p className="mt-2 leading-tight font-bold lg:text-lg">
      <Strokes w={title} />
    </p>
    <p className="mt-1 text-[0.9375rem] leading-snug text-mute">
      <Strokes w="18ch" />
      <br />
      <Strokes w={venue} />
    </p>
    <p className="mt-2 font-bold">
      <Strokes w="8ch" />
    </p>
  </>
);
