import type { CSSProperties } from 'react';
import Link from 'next/link';
import { EVENT_STATUS } from '@kataar/shared';
import { SaleNote, ShowCard } from '@/common/components/show-card';
import { CARD_SHAPE } from '@/common/constants/looks';
import { eventTypeLabel } from '@/common/helpers/event-label';
import { inkOn, paletteFor } from '@/common/helpers/poster-seed';
import { describeLine } from '@/modules/explore/helpers/event-line';
import type { EventRowProps, LineListProps, LineProps } from '@/modules/explore/types/components';

export const PosterRow = ({ events, now }: EventRowProps) => (
  <ul className="explore-row">
    {events.map((event) => (
      <li key={event.id} className="min-w-0">
        <ShowCard canSave slug={event.store.slug} event={event} now={now} />
      </li>
    ))}
  </ul>
);

/** On a wide screen the soonest lies above the others. */
export const LeadRow = ({ events, now }: EventRowProps) => (
  <ul className="explore-row explore-lead">
    {events.map((event, index) => (
      <li key={event.id} className="min-w-0">
        <ShowCard
          canSave
          shape={index === 0 ? CARD_SHAPE.WIDE : CARD_SHAPE.STANDING}
          slug={event.store.slug}
          event={event}
          now={now}
        />
      </li>
    ))}
  </ul>
);

/** Without posters: what decides stands in front, on a tag in the event's own ink. */
export const LineList = ({ events, line }: LineListProps) => (
  <ul className="explore-lines" style={{ '--rows': Math.ceil(events.length / 2) } as CSSProperties}>
    {events.map((event) => (
      <li key={event.id} className="min-w-0">
        <Line event={event} line={line} />
      </li>
    ))}
  </ul>
);

const Line = ({ event, line }: LineProps) => {
  const { lead, spokenLead, detail } = describeLine(event, line);
  const palette = paletteFor(event.id);
  const tagStyle = { '--tag': palette.ground, '--tag-ink': inkOn(palette) } as CSSProperties;
  return (
    <Link
      href={`/${event.store.slug}/events/${event.id}`}
      className="explore-line"
      style={tagStyle}
    >
      <div className="min-w-0">
        <span aria-hidden className="explore-line-lead figures">
          {lead}
        </span>
        <span className="sr-only">{spokenLead}, </span>
        <span className="mt-2 block text-[0.9375rem] font-medium text-mute">
          {detail}
          <span className="sr-only">. </span>
        </span>
      </div>
      <div className="min-w-0">
        <h3 className="line-clamp-2 leading-tight font-bold [overflow-wrap:anywhere] lg:text-lg">
          {event.name}
        </h3>
        <p className="mt-1 text-[0.9375rem] leading-snug text-mute">
          {[eventTypeLabel(event), event.venue.name, event.venue.city].filter(Boolean).join(', ')}
        </p>
        {event.status === EVENT_STATUS.ON_SALE && (
          <p className="text-[0.9375rem] font-bold">
            <SaleNote {...event} />
          </p>
        )}
      </div>
    </Link>
  );
};
