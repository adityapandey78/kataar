import { ShowCard } from '@/common/components/show-card';
import { CARD_SHAPE } from '@/common/constants/looks';
import { dayParts, todayIn } from '@/common/helpers/calendar';
import { STRIP_DAY } from '@/modules/explore/constants/page';
import { firstDay } from '@/modules/explore/helpers/filters';
import { monthGroups, monthInWords, stripsOf } from '@/modules/explore/helpers/months';
import type { Filters } from '@/modules/explore/types/explore';
import type { DayGroup, Strip } from '@/modules/explore/types/helpers';

/** Of all India as a rule, because people travel for these. Beside each stands its month, so ten nights and one look different before anybody has read a word. */
export const MonthList = ({
  filters,
  groups,
  now,
}: {
  filters: Filters;
  groups: DayGroup[];
  now: string;
}) => {
  const moment = Date.parse(now);
  return monthGroups(groups, firstDay(filters, moment)).map(({ month, events }) => (
    <section key={month} className="explore-month">
      <h3 className="display explore-month-name">
        {monthInWords(month, todayIn('Asia/Kolkata', moment))}
      </h3>
      <ul className="grid min-w-0 gap-9 lg:gap-11">
        {events.map((event) => (
          <li key={event.id} className="explore-festival">
            <ShowCard
              as="h4"
              shape={CARD_SHAPE.LYING}
              slug={event.store.slug}
              event={event}
              now={now}
              storeName={event.store.name}
            />
            <div aria-hidden className="grid gap-3">
              {stripsOf(event, month).map((strip) => (
                <MonthStrip key={strip.month} {...strip} />
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  ));
};

const FIELD = 24;
const APART = 8;
const WIDE = 4;
const HEIGHTS: Readonly<Record<Strip['days'][number], number>> = {
  [STRIP_DAY.ON]: FIELD,
  [STRIP_DAY.WEEKEND]: 9,
  [STRIP_DAY.ORDINARY]: 5,
};

/** A month as its days: those of the festival stand tall, and weekends half high. */
export const MonthStrip = ({
  month,
  days,
}: {
  /** Null: not known yet. */ month: string | null;
  days: Strip['days'];
}) => {
  const name = month ? ` ${dayParts(`${month}-01`).month.slice(0, 3)}` : '';
  return (
    <div className="figures text-sm text-faint">
      <svg
        viewBox={`0 0 ${days.length * APART - WIDE} ${FIELD}`}
        preserveAspectRatio="none"
        className="h-7 w-full fill-ink"
      >
        {days.map((day, place) => (
          <rect
            key={place}
            x={place * APART}
            y={FIELD - HEIGHTS[day]}
            width={WIDE}
            height={HEIGHTS[day]}
          />
        ))}
      </svg>
      <p className="mt-1 flex justify-between">
        <span>1{name}</span>
        <span>
          {days.length}
          {name}
        </span>
      </p>
    </div>
  );
};
