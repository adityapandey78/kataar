import Link from 'next/link';
import { EVENT_STATUS, PLACES_LEFT } from '@kataar/shared';
import { OutingFacts } from '@/common/components/outing-facts';
import { BlankPoster, Poster, PosterPile } from '@/common/components/poster';
import { SaveOnPoster } from '@/common/components/save-event';
import { Strokes } from '@/common/components/strokes';
import { CARD_SHAPE } from '@/common/constants/looks';
import { cardDays } from '@/common/helpers/event-days';
import { labelOf } from '@/common/helpers/event-label';
import { formatDateTime, formatDayTime, formatFrom } from '@/common/helpers/format';
import { paletteFor } from '@/common/helpers/poster-seed';
import type { ListedEvent } from '@/common/types/event';

interface Props {
  slug: string;
  event: ListedEvent;
  /** By the server's clock, from the answer the event came in. */
  now: string;
  /** Where events of several stores stand together. */
  storeName?: string;
  shape?: keyof typeof SHAPES;
  /** Instead of its day and time, where some of that is said already. */
  when?: string;
  /** Said after the place, where `when` leaves the time out. */
  time?: string;
  /** One below the heading it stands under. */
  as?: 'h3' | 'h4';
  /** With a sign on its poster that keeps it for later. */
  canSave?: boolean;
}

/** Where its words stand, and how large; `corner` is the right one of its poster. A row of standing posters is for strolling, and lying ones are for reading what is on. */
const SHAPES = {
  standing: {
    card: 'block',
    poster: '',
    words: 'mt-3.5',
    name: 'leading-tight font-bold lg:text-lg',
    corner: 'right-0',
  },
  lying: {
    card: 'flex gap-4 lg:gap-5',
    poster: 'w-26 shrink-0 self-start',
    words: 'min-w-0',
    name: 'leading-tight font-bold lg:text-lg',
    corner: 'left-15',
  },
  /** With the day to itself. */
  large: {
    card: 'flex gap-4 lg:gap-7',
    poster: 'w-26 shrink-0 self-start lg:w-44',
    words: 'min-w-0',
    name: 'leading-tight font-bold lg:display lg:text-4xl',
    corner: 'left-15 lg:left-33',
  },
  /** Beside a larger one, where there is room for that. */
  beside: {
    card: 'block lg:flex lg:gap-5',
    poster: 'lg:w-26 lg:shrink-0 lg:self-start',
    words: 'min-w-0 max-lg:mt-3.5',
    name: 'leading-tight font-bold lg:text-lg',
    corner: 'max-lg:right-0 lg:left-15',
  },
};

/** An event as a store or Explore sells it: its poster, when, where and from what price. */
export const ShowCard = ({
  slug,
  event,
  now,
  storeName,
  shape = CARD_SHAPE.STANDING,
  when,
  time,
  as: Name = 'h3',
  canSave = false,
}: Props) => {
  const { name, city } = event.venue;
  const grey = event.status === EVENT_STATUS.CLOSED || event.left === PLACES_LEFT.NONE;
  const { dark, paper } = paletteFor(event.id);
  const look = SHAPES[shape];
  // Whoever strolls past a row of posters does not read five facts on each
  const isOuting =
    event.level !== null && (shape === CARD_SHAPE.LYING || shape === CARD_SHAPE.LARGE);
  const place = [isOuting ? `Meet at ${name}` : name, city].filter(Boolean).join(', ');
  const card = (
    <Link href={`/${slug}/events/${event.id}`} className={`poster-link ${look.card}`}>
      <PosterPile
        seed={event.id}
        more={moreOf(event)}
        className={`${look.poster} ${grey ? 'opacity-55 grayscale' : ''}`}
      >
        <Poster seed={event.id} name={event.name} picture={event.poster} className="aspect-[4/5]" />
      </PosterPile>
      <div className={look.words}>
        <p
          className="label inline-block rounded-[3px] px-1.5 pt-1 pb-0.5"
          style={grey ? { background: 'var(--color-lifted)' } : { background: paper, color: dark }}
        >
          {labelOf(event)}
        </p>
        <Name className={`mt-2 line-clamp-2 text-balance ${look.name}`}>{event.name}</Name>
        {/* No list has passes in it */}
        {isOuting && (
          <OutingFacts
            event={{ ...event, isPass: false }}
            className="mt-1.5 text-[0.9375rem] leading-snug"
          />
        )}
        <p className="mt-1 text-[0.9375rem] leading-snug text-mute">
          {when ?? cardDays(event, now)}
          <br />
          {place}
          {time && (
            <>
              , <span className="whitespace-nowrap">{time}</span>
            </>
          )}
        </p>
        {event.status === EVENT_STATUS.ON_SALE && <Price {...event} />}
        {storeName && (
          <p className="mt-1 text-[0.9375rem] leading-snug text-faint">by {storeName}</p>
        )}
      </div>
    </Link>
  );
  if (!canSave) {
    return card;
  }
  return (
    <div className="relative">
      {card}
      <SaveOnPoster event={event} className={look.corner} />
    </div>
  );
};

/** Dates besides the one that stands there. */
export const moreOf = ({ series }: Pick<ListedEvent, 'series'>): number =>
  series ? series.dates + series.times : 0;

const Price = ({ cheapest, left, salesOpenAt, nextTicketsAt, venue }: ListedEvent) => {
  if (left === PLACES_LEFT.NONE) {
    return <p className="mt-2 font-bold text-mute">Sold out</p>;
  }
  return (
    <p className="figures mt-2 flex flex-wrap gap-x-3 font-bold">
      {formatFrom(cheapest)}
      {salesOpenAt && <span>Opens {formatDateTime(salesOpenAt, venue.timezone)}</span>}
      {nextTicketsAt && <span>Next tickets {formatDayTime(nextTicketsAt, venue.timezone)}</span>}
      {left === PLACES_LEFT.FEW && !salesOpenAt && !nextTicketsAt && (
        <span className="text-alert">Few left</span>
      )}
    </p>
  );
};

/** The same card before its event is known. Each line has the height it will have. */
export const BlankShowCard = ({
  title,
  venue,
  shape = CARD_SHAPE.STANDING,
}: {
  title: string;
  venue: string;
  shape?: keyof typeof SHAPES;
}) => (
  <div className={SHAPES[shape].card}>
    <BlankPoster className={`aspect-[4/5] ${SHAPES[shape].poster}`} />
    <div className={`grow ${SHAPES[shape].words}`}>
      <p className="label inline-block pt-1 pb-0.5">
        <Strokes w="12ch" />
      </p>
      <p className={`mt-2 ${SHAPES[shape].name}`}>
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
    </div>
  </div>
);
