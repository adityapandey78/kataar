import { ShowCard } from '@/common/components/show-card';
import { CARD_SHAPE } from '@/common/constants/looks';
import { INDIA_TIME_ZONE } from '@/common/constants/time';
import { dayParts, todayIn } from '@/common/helpers/calendar';
import { STRIP_DAY, type StripDay } from '@/modules/explore/constants/page';
import { findFirstDay } from '@/modules/explore/helpers/day-range';
import { buildMonthStrips, formatMonth, groupByMonth } from '@/modules/explore/helpers/months';
import type { MonthListProps } from '@/modules/explore/types/components';

export const MonthList = ({ filters, groups, now }: MonthListProps) => {
  const nowMs = Date.parse(now);
  const today = todayIn(INDIA_TIME_ZONE, nowMs);
  const months = groupByMonth(groups, findFirstDay(filters, nowMs));
  return months.map(({ month, events }) => (
    <section key={month} className="explore-month">
      <h3 className="display explore-month-name">{formatMonth(month, today)}</h3>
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
              {buildMonthStrips(event, month).map((strip) => (
                <MonthStrip key={strip.month} month={strip.month} days={strip.days} />
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  ));
};

const STRIP_HEIGHT = 24;
const STROKE_WIDTH = 4;
const STROKE_SPACING = 8;
const STROKE_HEIGHTS: Readonly<Record<StripDay, number>> = {
  [STRIP_DAY.ON]: STRIP_HEIGHT,
  [STRIP_DAY.WEEKEND]: 9,
  [STRIP_DAY.ORDINARY]: 5,
};

/** A month as its days: those of the festival stand tall, and weekends half high. `month` is null while nobody knows it. */
export const MonthStrip = ({ month, days }: { month: string | null; days: StripDay[] }) => {
  const monthName = month ? ` ${dayParts(`${month}-01`).month.slice(0, 3)}` : '';
  const width = days.length * STROKE_SPACING - (STROKE_SPACING - STROKE_WIDTH);
  return (
    <div className="figures text-sm text-faint">
      <svg
        viewBox={`0 0 ${width} ${STRIP_HEIGHT}`}
        preserveAspectRatio="none"
        className="h-7 w-full fill-ink"
      >
        {days.map((day, index) => (
          <rect
            key={index}
            x={index * STROKE_SPACING}
            y={STRIP_HEIGHT - STROKE_HEIGHTS[day]}
            width={STROKE_WIDTH}
            height={STROKE_HEIGHTS[day]}
          />
        ))}
      </svg>
      <p className="mt-1 flex justify-between">
        <span>1{monthName}</span>
        <span>
          {days.length}
          {monthName}
        </span>
      </p>
    </div>
  );
};
