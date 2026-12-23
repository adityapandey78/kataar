import Link from 'next/link';
import type { PlacesLeft } from '@kataar/shared';
import { Poster } from '@/common/components/poster';
import { CATEGORIES } from '@/common/constants/categories';
import { formatDateTime, formatDayTime, formatFrom } from '@/common/helpers/format';
import { paletteFor } from '@/common/helpers/poster-seed';
import type { ListedEvent } from '@/common/types/event';

interface Props {
  slug: string;
  event: ListedEvent;
  /** Where events of several stores stand together. */
  storeName?: string;
  /** Unknown where the list does not say. */
  left?: PlacesLeft;
}

/** An event as a store or Explore sells it: its poster, when, where and from what price. */
export function ShowCard({ slug, event, storeName, left }: Props) {
  const { timezone, name, city } = event.venue;
  const grey = event.status === 'closed' || left === 'none';
  const { dark, paper } = paletteFor(event.id);
  return (
    <Link href={`/${slug}/events/${event.id}`} className="poster-link block">
      <Poster seed={event.id} name={event.name} className={`aspect-[4/5] ${grey ? 'opacity-55 grayscale' : ''}`} />
      <p className="label mt-3.5 inline-block rounded-[3px] px-1.5 pt-1 pb-0.5" style={grey ? { background: 'var(--color-lifted)' } : { background: paper, color: dark }}>
        {CATEGORIES[event.category].one}
      </p>
      <h3 className="mt-2 line-clamp-2 leading-tight font-bold text-balance lg:text-lg">{event.name}</h3>
      <p className="mt-1 text-[0.9375rem] leading-snug text-mute">
        {formatDayTime(event.startsAt, timezone)}
        <br />
        {city ? `${name}, ${city}` : name}
      </p>
      {event.status === 'on_sale' && <Price event={event} left={left} />}
      {storeName && <p className="mt-1 text-[0.9375rem] leading-snug text-faint">by {storeName}</p>}
    </Link>
  );
}

function Price({ event, left }: Pick<Props, 'event' | 'left'>) {
  if (left === 'none') return <p className="mt-2 font-bold text-mute">Sold out</p>;
  return (
    <p className="figures mt-2 flex flex-wrap gap-x-3 font-bold">
      {formatFrom(event.cheapest)}
      {event.salesOpenAt && <span>Opens {formatDateTime(event.salesOpenAt, event.venue.timezone)}</span>}
      {left === 'few' && !event.salesOpenAt && <span className="text-alert">Few left</span>}
    </p>
  );
}
