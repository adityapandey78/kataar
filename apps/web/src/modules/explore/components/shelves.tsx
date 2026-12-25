import Link from 'next/link';
import type { ReactNode } from 'react';
import { DISCOVER_SORT } from '@kataar/shared';
import { ShowCard } from '@/common/components/show-card';
import { CARD_SHAPE } from '@/common/constants/looks';
import { dayParts, rangeInWords } from '@/common/helpers/calendar';
import { formatCount } from '@/common/helpers/format';
import { NAMED_DAY } from '@/modules/explore/constants/filters';
import { exploreHref } from '@/modules/explore/helpers/address';
import { whenOnDay } from '@/modules/explore/helpers/days';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import { PICKED_ABOUT } from '@/modules/explore/helpers/title';
import type { Filters, ShelvesAnswer } from '@/modules/explore/types/explore';
import type { FoundEvent } from '@/modules/explore/types/helpers';

/** What somebody who strolls sees first: a few events for this weekend, and a few that nobody has seen yet. */
export const TopShelves = ({
  filters,
  shelves: { weekend, picked, fresh, now },
}: {
  filters: Filters;
  shelves: ShelvesAnswer;
}) => {
  return (
    <>
      {weekend && (
        <Shelf
          title="This weekend"
          more={rangeInWords({ from: weekend.days[0]!.day, to: weekend.days.at(-1)!.day })}
          all={{
            href: exploreHref({ ...filters, when: NAMED_DAY.WEEKEND }),
            words: `See all ${formatCount(weekend.events)}`,
          }}
        >
          <div
            className={`grid gap-x-14 gap-y-9 ${weekend.days.length > 1 ? 'lg:grid-cols-2' : ''}`}
          >
            {weekend.days.map(({ day, events }) => (
              <section key={day} className="min-w-0">
                <DayName day={day} />
                <ul className="explore-weekend">
                  {events.map((event, place) => (
                    <li key={event.id} className="min-w-0">
                      <ShowCard
                        canSave
                        as="h4"
                        shape={place === 0 ? CARD_SHAPE.STANDING : CARD_SHAPE.BESIDE}
                        slug={event.store.slug}
                        event={event}
                        now={now}
                        when={whenOnDay(event, day, now)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Shelf>
      )}
      {picked.length > 0 && (
        <Shelf
          title="Picked by Kataar"
          more={PICKED_ABOUT}
          all={{ href: exploreHref({ ...filters, picked: true }), words: 'See the list' }}
        >
          <Row events={picked} now={now} />
        </Shelf>
      )}
      {fresh.length > 0 && (
        <Shelf
          title="New this week"
          more="Went on sale in the last 7 days"
          all={{
            href: exploreHref({ ...filters, sort: DISCOVER_SORT.NEW }),
            words: 'See the newest',
          }}
        >
          <Row events={fresh} now={now} />
        </Shelf>
      )}
    </>
  );
};

/** For a city that has only a few. */
export const Elsewhere = ({ shelves: { elsewhere, now } }: { shelves: ShelvesAnswer }) =>
  elsewhere.length > 0 && (
    <Shelf
      title="Elsewhere in India"
      more="Worth a train ride"
      all={{ href: exploreHref(NO_FILTERS), words: 'See every city' }}
    >
      <Row events={elsewhere} now={now} />
    </Shelf>
  );

const Row = ({ events, now }: { events: FoundEvent[]; now: string }) => (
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
  more,
  all,
  children,
}: {
  title: string;
  more: string;
  all: { href: string; words: string };
  children: ReactNode;
}) => {
  return (
    <section aria-label={title} className="mt-12 first:mt-8 lg:mt-20 lg:first:mt-12">
      <div className="mb-5 flex items-end justify-between gap-5 lg:mb-7">
        <div>
          <h2 className="text-2xl font-bold tracking-[-0.02em] lg:text-3xl">{title}</h2>
          <p className="mt-1 text-mute">{more}</p>
        </div>
        <Link
          href={all.href}
          className="shrink-0 py-2 font-semibold underline decoration-2 underline-offset-4"
        >
          {all.words}
        </Link>
      </div>
      {children}
    </section>
  );
};

const DayName = ({ day }: { day: string }) => {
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
