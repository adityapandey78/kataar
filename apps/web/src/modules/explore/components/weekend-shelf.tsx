import { SHELF_NAME } from '@kataar/shared';
import { ShowCard } from '@/common/components/show-card';
import { CARD_SHAPE } from '@/common/constants/looks';
import { SHELF_TITLES } from '@/common/constants/shelf-titles';
import { dayParts, rangeInWords } from '@/common/helpers/calendar';
import { formatCount } from '@/common/helpers/format';
import { Shelf } from '@/modules/explore/components/shelf';
import { SHELF_FILTERS } from '@/modules/explore/constants/shelves';
import { exploreHref } from '@/modules/explore/helpers/address';
import { dateTextOnDay } from '@/modules/explore/helpers/days';
import type { WeekendShelfProps } from '@/modules/explore/types/components';

export const WeekendShelf = ({
  filters,
  weekend: { days, events: eventCount },
  now,
}: WeekendShelfProps) => {
  // On Sunday, and on a Saturday night
  const isOneDay = days.length === 1;
  return (
    <Shelf
      title={SHELF_TITLES[SHELF_NAME.WEEKEND]}
      subtitle={rangeInWords({ from: days[0]!.day, to: days.at(-1)!.day })}
      href={exploreHref({ ...filters, ...SHELF_FILTERS[SHELF_NAME.WEEKEND] })}
      linkText={`See all ${formatCount(eventCount)}`}
    >
      <div className={`grid gap-x-14 gap-y-9 ${isOneDay ? '' : 'lg:grid-cols-2'}`}>
        {days.map(({ day, events }) => (
          <section key={day} className="min-w-0">
            <DayHeading day={day} />
            <ul className={isOneDay ? 'explore-row' : 'explore-weekend'}>
              {events.map((event, index) => (
                <li key={event.id} className="min-w-0">
                  <ShowCard
                    canSave
                    as="h4"
                    shape={isOneDay || index === 0 ? CARD_SHAPE.STANDING : CARD_SHAPE.BESIDE}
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
};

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
