import Link from 'next/link';
import { EVENT_STATUS, PLACES_LEFT } from '@kataar/shared';
import { BlankText } from '@/common/components/blank-text';
import { OutingFacts } from '@/common/components/outing-facts';
import { BlankPoster, Poster, PosterPile } from '@/common/components/poster';
import { SaveOnPoster } from '@/common/components/save-event';
import { CARD_SHAPE, type CardShape } from '@/common/constants/looks';
import { cardDatesText, countMoreDates } from '@/common/helpers/event-days';
import { eventTypeLabel } from '@/common/helpers/event-label';
import { formatDateTime, formatDayTime, formatFrom } from '@/common/helpers/format';
import { paletteFor } from '@/common/helpers/poster-seed';
import type { ShowCardProps } from '@/common/types/components';
import type { ListedEvent } from '@/common/types/event';

const SHAPE_CLASSES: Readonly<
  Record<CardShape, Record<'card' | 'poster' | 'text' | 'name' | 'saveButton', string>>
> = {
  [CARD_SHAPE.STANDING]: {
    card: 'block',
    poster: '',
    text: 'mt-3.5',
    name: 'leading-tight font-bold lg:text-lg',
    saveButton: 'right-0',
  },
  [CARD_SHAPE.LYING]: {
    card: 'flex gap-4 lg:gap-5',
    poster: 'w-26 shrink-0 self-start',
    text: 'min-w-0',
    name: 'leading-tight font-bold lg:text-lg',
    saveButton: 'left-15',
  },
  [CARD_SHAPE.LARGE]: {
    card: 'flex gap-4 lg:gap-7',
    poster: 'w-26 shrink-0 self-start lg:w-44',
    text: 'min-w-0',
    name: 'leading-tight font-bold lg:display lg:text-4xl',
    saveButton: 'left-15 lg:left-33',
  },
  [CARD_SHAPE.BESIDE]: {
    card: 'block lg:flex lg:gap-5',
    poster: 'lg:w-26 lg:shrink-0 lg:self-start',
    text: 'min-w-0 max-lg:mt-3.5',
    name: 'leading-tight font-bold lg:text-lg',
    saveButton: 'max-lg:right-0 lg:left-15',
  },
  [CARD_SHAPE.WIDE]: {
    card: 'block lg:flex lg:items-center lg:gap-10',
    poster: 'lg:w-96 lg:shrink-0',
    text: 'min-w-0 max-lg:mt-3.5',
    name: 'leading-tight font-bold lg:display lg:line-clamp-3 lg:pb-[0.12em] lg:text-6xl',
    saveButton: 'max-lg:right-0 lg:left-85',
  },
};

export const ShowCard = ({ canSave = false, ...card }: ShowCardProps) => {
  const { event, shape = CARD_SHAPE.STANDING } = card;
  if (!canSave) {
    return <CardLink {...card} shape={shape} />;
  }
  return (
    <div className="relative">
      <CardLink {...card} shape={shape} />
      <SaveOnPoster event={event} className={SHAPE_CLASSES[shape].saveButton} />
    </div>
  );
};

const CardLink = ({
  slug,
  event,
  now,
  storeName,
  shape,
  dateText = cardDatesText(event, now),
  timeText,
  as: Name = 'h3',
}: Omit<ShowCardProps, 'canSave' | 'shape'> & { shape: CardShape }) => {
  const classes = SHAPE_CLASSES[shape];
  const isUnavailable = event.status === EVENT_STATUS.CLOSED || event.left === PLACES_LEFT.NONE;
  // Whoever strolls past a row of posters does not read five facts on each
  const hasRoomForFacts = shape === CARD_SHAPE.LYING || shape === CARD_SHAPE.LARGE;
  const isOuting = event.level !== null && hasRoomForFacts;
  const { name: venueName, city } = event.venue;
  const place = [isOuting ? `Meet at ${venueName}` : venueName, city].filter(Boolean).join(', ');
  return (
    <Link href={`/${slug}/events/${event.id}`} className={`poster-link ${classes.card}`}>
      <PosterPile
        seed={event.id}
        more={countMoreDates(event)}
        className={`${classes.poster} ${isUnavailable ? 'opacity-55 grayscale' : ''}`}
      >
        <Poster seed={event.id} name={event.name} picture={event.poster} className="aspect-[4/5]" />
      </PosterPile>
      <div className={classes.text}>
        <TypeLabel event={event} isUnavailable={isUnavailable} />
        <Name className={`mt-2 line-clamp-2 text-balance ${classes.name}`}>{event.name}</Name>
        {/* No list has passes in it */}
        {isOuting && (
          <OutingFacts
            event={{ ...event, isPass: false }}
            className="mt-1.5 text-[0.9375rem] leading-snug"
          />
        )}
        <p className="mt-1 text-[0.9375rem] leading-snug text-mute">
          {dateText}
          <br />
          {place}
          {timeText && (
            <>
              , <span className="whitespace-nowrap">{timeText}</span>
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
};

const TypeLabel = ({ event, isUnavailable }: { event: ListedEvent; isUnavailable: boolean }) => {
  const { dark, paper } = paletteFor(event.id);
  return (
    <p
      className="label inline-block rounded-[3px] px-1.5 pt-1 pb-0.5"
      style={
        isUnavailable ? { background: 'var(--color-lifted)' } : { background: paper, color: dark }
      }
    >
      {eventTypeLabel(event)}
    </p>
  );
};

const Price = (event: ListedEvent) => {
  if (event.left === PLACES_LEFT.NONE) {
    return <p className="mt-2 font-bold text-mute">Sold out</p>;
  }
  return (
    <p className="figures mt-2 flex flex-wrap gap-x-3 font-bold">
      {formatFrom(event.cheapest)}
      <SaleNote {...event} />
    </p>
  );
};

/** What a buyer has to know about the tickets beside their price. */
export const SaleNote = ({
  left,
  salesOpenAt,
  nextTicketsAt,
  venue,
}: Pick<ListedEvent, 'left' | 'salesOpenAt' | 'nextTicketsAt' | 'venue'>) => {
  const isOnSaleNow = !salesOpenAt && !nextTicketsAt;
  return (
    <>
      {salesOpenAt && <span>Opens {formatDateTime(salesOpenAt, venue.timezone)}</span>}
      {nextTicketsAt && <span>Next tickets {formatDayTime(nextTicketsAt, venue.timezone)}</span>}
      {left === PLACES_LEFT.FEW && isOnSaleNow && <span className="text-alert">Few left</span>}
    </>
  );
};

export const BlankShowCard = ({
  title,
  venue,
  shape = CARD_SHAPE.STANDING,
}: {
  title: string;
  venue: string;
  shape?: CardShape;
}) => {
  const classes = SHAPE_CLASSES[shape];
  return (
    <div className={classes.card}>
      <BlankPoster className={`aspect-[4/5] ${classes.poster}`} />
      <div className={`grow ${classes.text}`}>
        <p className="label inline-block pt-1 pb-0.5">
          <BlankText width="12ch" />
        </p>
        <p className={`mt-2 ${classes.name}`}>
          <BlankText width={title} />
        </p>
        <p className="mt-1 text-[0.9375rem] leading-snug text-mute">
          <BlankText width="18ch" />
          <br />
          <BlankText width={venue} />
        </p>
        <p className="mt-2 font-bold">
          <BlankText width="8ch" />
        </p>
      </div>
    </div>
  );
};
