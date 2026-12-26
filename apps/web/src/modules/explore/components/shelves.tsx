import Link from 'next/link';
import type { ReactNode } from 'react';
import { DISCOVER_SORT } from '@kataar/shared';
import { ShowCard } from '@/common/components/show-card';
import { CARD_SHAPE } from '@/common/constants/looks';
import { dayParts, rangeInWords } from '@/common/helpers/calendar';
import { formatCount } from '@/common/helpers/format';
import { NAMED_DAY } from '@/modules/explore/constants/filters';
import { exploreHref } from '@/modules/explore/helpers/address';
import { dateTextOnDay } from '@/modules/explore/helpers/days';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import { PICKED_DESCRIPTION } from '@/modules/explore/helpers/title';
import type { WeekendShelfProps } from '@/modules/explore/types/components';
import type { Filters, ShelvesAnswer } from '@/modules/explore/types/explore';
import type { FoundEvent } from '@/modules/explore/types/helpers';

export const TopShelves = ({
  filters,
  shelves: { weekend, picked, fresh, now },
}: {
  filters: Filters;
  shelves: ShelvesAnswer;
}) => (
  <>
    {weekend && <WeekendShelf filters={filters} weekend={weekend} now={now} />}
    {picked.length > 0 && (
      <Shelf
        title="Picked by Kataar"
        subtitle={PICKED_DESCRIPTION}
        href={exploreHref({ ...filters, picked: true })}
        linkText="See the list"
      >
        <EventRow events={picked} now={now} />
      </Shelf>
    )}
    {fresh.length > 0 && (
      <Shelf
        title="New this week"
        subtitle="Went on sale in the last 7 days"
        href={exploreHref({ ...filters, sort: DISCOVER_SORT.NEW })}
        linkText="See the newest"
      >
        <EventRow events={fresh} now={now} />
      </Shelf>
    )}
  </>
);

export const OtherCitiesShelf = ({ shelves: { elsewhere, now } }: { shelves: ShelvesAnswer }) =>
  elsewhere.length > 0 && (
    <Shelf
      title="Elsewhere in India"
      subtitle="Worth a train ride"
      href={exploreHref(NO_FILTERS)}
      linkText="See every city"
    >
      <EventRow events={elsewhere} now={now} />
    </Shelf>
  );

const WeekendShelf = ({
  filters,
  weekend: { days, events: eventCount },
  now,
}: WeekendShelfProps) => (
  <Shelf
    title="This weekend"
    subtitle={rangeInWords({ from: days[0]!.day, to: days.at(-1)!.day })}
    href={exploreHref({ ...filters, when: NAMED_DAY.WEEKEND })}
    linkText={`See all ${formatCount(eventCount)}`}
  >
    <div className={`grid gap-x-14 gap-y-9 ${days.length > 1 ? 'lg:grid-cols-2' : ''}`}>
      {days.map(({ day, events }) => (
        <section key={day} className="min-w-0">
          <DayHeading day={day} />
          <ul className="explore-weekend">
            {events.map((event, index) => (
              <li key={event.id} className="min-w-0">
                <ShowCard
                  canSave
                  as="h4"
                  shape={index === 0 ? CARD_SHAPE.STANDING : CARD_SHAPE.BESIDE}
                  slug={event.store.slug}
                  event={event}
                  now={now}
                  dateText={dateTextOnDay(event, day, now)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  </Shelf>
);

const DayHeading = ({ day }: { day: string }) => {
  const { date, weekday, month } = dayParts(day);
  return (
    <h3 className="mb-4 flex items-baseline gap-2.5">
      <span className="display text-[2.5rem] lg:text-[3.25rem]">{weekday}</span>
      <span className="font-semibold text-mute">
        {date} {month}
      </span>
    </h3>
  );
};

const EventRow = ({ events, now }: { events: FoundEvent[]; now: string }) => (
  <ul className="explore-row">
    {events.map((event) => (
      <li key={event.id} className="min-w-0">
        <ShowCard canSave slug={event.store.slug} event={event} now={now} />
      </li>
    ))}
  </ul>
);

const Shelf = ({
  title,
  subtitle,
  href,
  linkText,
  children,
}: {
  title: string;
  subtitle: string;
  href: string;
  linkText: string;
  children: ReactNode;
}) => (
  <section aria-label={title} className="mt-12 first:mt-8 lg:mt-20 lg:first:mt-12">
    <div className="mb-5 flex items-end justify-between gap-5 lg:mb-7">
      <div>
        <h2 className="text-2xl font-bold tracking-[-0.02em] lg:text-3xl">{title}</h2>
        <p className="mt-1 text-mute">{subtitle}</p>
      </div>
      <Link
        href={href}
        className="shrink-0 py-2 font-semibold underline decoration-2 underline-offset-4"
      >
        {linkText}
      </Link>
    </div>
    {children}
  </section>
);
