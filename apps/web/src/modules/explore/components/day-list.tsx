import { ButtonLink } from '@/common/components/button';
import { ShowCard } from '@/common/components/show-card';
import { DAY_NAME } from '@/common/constants/day-names';
import { BUTTON_SIZE, BUTTON_TONE, CARD_SHAPE } from '@/common/constants/looks';
import { formatCount } from '@/common/helpers/format';
import { getLinkRel } from '@/modules/explore/components/list-link';
import { ROW_GRID_CLASS } from '@/modules/explore/constants/page';
import { exploreHref } from '@/modules/explore/helpers/address';
import { findFirstDay } from '@/modules/explore/helpers/day-range';
import { buildCardDateTexts, buildDayTitle, filterByDay } from '@/modules/explore/helpers/days';
import type { DayListProps, DaySectionProps } from '@/modules/explore/types/components';
import type { DayTitle } from '@/modules/explore/types/helpers';

export const DayList = ({ filters, groups, now, hiddenEventId }: DayListProps) =>
  groups.map((group) => {
    const events = group.events.filter(({ id }) => id !== hiddenEventId);
    if (events.length === 0) {
      return null;
    }
    return (
      <DaySection
        key={group.day ?? 'now'}
        filters={filters}
        group={group}
        events={events}
        now={now}
      />
    );
  });

const DaySection = ({ filters, group, events, now }: DaySectionProps) => {
  const { day, totalCount } = group;
  const title = buildDayTitle(group, now);
  const dayFilters = filterByDay(filters, day ?? findFirstDay(filters, Date.parse(now)), now);
  const isOnlyEvent = events.length === 1;
  return (
    <section className="explore-day">
      <DayHeading {...title} />
      <div className="min-w-0">
        <ul className={ROW_GRID_CLASS}>
          {events.map((event) => {
            const { dateText, timeText } = buildCardDateTexts(event, group, now);
            return (
              <li key={event.id} className={`min-w-0 ${isOnlyEvent ? 'lg:col-span-2' : ''}`}>
                <ShowCard
                  canSave
                  as="h4"
                  shape={isOnlyEvent ? CARD_SHAPE.LARGE : CARD_SHAPE.LYING}
                  slug={event.store.slug}
                  event={event}
                  now={now}
                  dateText={dateText}
                  timeText={timeText}
                  storeName={event.store.name}
                />
              </li>
            );
          })}
        </ul>
        {totalCount !== null && (
          <ButtonLink
            href={exploreHref(dayFilters)}
            rel={getLinkRel(dayFilters)}
            tone={BUTTON_TONE.QUIET}
            size={BUTTON_SIZE.SMALL}
            className="mt-7"
          >
            {day === null ? 'See what else is on' : seeAllText(totalCount, title.name)}
          </ButtonLink>
        )}
      </div>
    </section>
  );
};

const DayHeading = ({ number, name, detail }: DayTitle) => (
  <h3 className="explore-date">
    {number && <span className="display text-[2.75rem] lg:text-[3.5rem]">{number}</span>}
    <span className="leading-tight">
      <span className={number ? 'font-bold' : 'display text-3xl'}>{name}</span>
      <br />
      <span className="text-[0.9375rem] font-normal text-mute">{detail}</span>
    </span>
  </h3>
);

const seeAllText = (totalCount: number, dayName: string): string => {
  const isTodayOrTomorrow = dayName === DAY_NAME.TODAY || dayName === DAY_NAME.TOMORROW;
  const dayText = isTodayOrTomorrow ? dayName.toLowerCase() : `on ${dayName}`;
  return `See all ${formatCount(totalCount)} ${dayText}`;
};
