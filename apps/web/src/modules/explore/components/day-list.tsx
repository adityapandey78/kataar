import { ButtonLink } from '@/common/components/button';
import { ShowCard } from '@/common/components/show-card';
import { DAY_NAME } from '@/common/constants/day-names';
import { BUTTON_SIZE, BUTTON_TONE, CARD_SHAPE } from '@/common/constants/looks';
import { formatCount } from '@/common/helpers/format';
import { relOf } from '@/modules/explore/components/list-link';
import { exploreHref } from '@/modules/explore/helpers/address';
import {
  cardWords,
  type DayGroup,
  type DayTitle,
  dayTitle,
  onlyDay,
} from '@/modules/explore/helpers/days';
import { firstDay } from '@/modules/explore/helpers/filters';
import type { Filters } from '@/modules/explore/types';

interface Props {
  filters: Filters;
  groups: DayGroup[];
  now: string;
  without?: string;
}

/** Events under the day they are on, because people ask what is on that day. */
export const DayList = ({ filters, groups, now, without }: Props) => {
  return groups.map((group) => {
    const { day, events, all } = group;
    const shown = events.filter(({ id }) => id !== without);
    if (shown.length === 0) {
      return null;
    }
    const title = dayTitle(group, now);
    const whole = onlyDay(filters, day ?? firstDay(filters, Date.parse(now)), now);
    return (
      <section key={day ?? 'now'} className="explore-day">
        <DayHead {...title} />
        <div className="min-w-0">
          <ul className="grid gap-x-7 gap-y-8 lg:grid-cols-2">
            {shown.map((event) => (
              <li key={event.id} className={`min-w-0 ${shown.length === 1 ? 'lg:col-span-2' : ''}`}>
                <ShowCard
                  canSave
                  as="h4"
                  shape={shown.length === 1 ? CARD_SHAPE.LARGE : CARD_SHAPE.LYING}
                  slug={event.store.slug}
                  event={event}
                  now={now}
                  {...cardWords(event, group, now)}
                  storeName={event.store.name}
                />
              </li>
            ))}
          </ul>
          {all !== null && (
            <ButtonLink
              href={exploreHref(whole)}
              rel={relOf(whole)}
              tone={BUTTON_TONE.QUIET}
              size={BUTTON_SIZE.SMALL}
              className="mt-7"
            >
              {day === null ? 'See what else is on' : allOf(all, title.name)}
            </ButtonLink>
          )}
        </div>
      </section>
    );
  });
};

/** "See all 8 on Saturday", and nobody says "on today". */
const allOf = (all: number, day: string) =>
  `See all ${formatCount(all)} ${day === DAY_NAME.TODAY || day === DAY_NAME.TOMORROW ? day.toLowerCase() : `on ${day}`}`;

const DayHead = ({ number, name, more }: DayTitle) => {
  return (
    <h3 className="explore-date">
      {number && <span className="display text-[2.75rem] lg:text-[3.5rem]">{number}</span>}
      <span className="leading-tight">
        <span className={number ? 'font-bold' : 'display text-3xl'}>{name}</span>
        <br />
        <span className="text-[0.9375rem] font-normal text-mute">{more}</span>
      </span>
    </h3>
  );
};
