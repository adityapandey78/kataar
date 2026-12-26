import { weekendOf } from '@kataar/shared';
import { INDIA_TIME_ZONE } from '@/common/constants/time';
import { addDays, rangeInWords, todayIn, weekday } from '@/common/helpers/calendar';
import type { DayRange } from '@/common/types/helpers';
import { WHEN_NAMES } from '@/modules/explore/constants/filter-names';
import { NAMED_DAY, type NamedDays } from '@/modules/explore/constants/filters';
import { SUNDAY } from '@/modules/explore/constants/weekdays';
import type { Filters } from '@/modules/explore/types/explore';

export const toDayRange = (namedDays: NamedDays, now: number): DayRange => {
  const today = todayIn(INDIA_TIME_ZONE, now);
  switch (namedDays) {
    case NAMED_DAY.TODAY:
      return { from: today, to: today };
    case NAMED_DAY.TOMORROW: {
      const tomorrow = addDays(today, 1);
      return { from: tomorrow, to: tomorrow };
    }
    case NAMED_DAY.WEEKEND: {
      const days = weekendOf(today);
      return { from: days[0]!, to: days.at(-1)! };
    }
    case NAMED_DAY.NEXT_WEEKEND: {
      const thisSunday = addDays(today, SUNDAY - weekday(today));
      return { from: addDays(thisSunday, 6), to: addDays(thisSunday, 7) };
    }
    case NAMED_DAY.WEEK:
      return { from: today, to: addDays(today, 6) };
  }
};

export const findDayRange = (when: Filters['when'], now: number): DayRange | null =>
  typeof when === 'string' ? toDayRange(when, now) : when;

export const findFirstDay = ({ when }: Filters, now: number): string => {
  const today = todayIn(INDIA_TIME_ZONE, now);
  const chosenDays = findDayRange(when, now);
  return chosenDays && chosenDays.from > today ? chosenDays.from : today;
};

/** "This weekend", or "10 Jan to 12 Jan". */
export const describeDays = (when: Filters['when']): string | null => {
  if (when === null) {
    return null;
  }
  return typeof when === 'string' ? WHEN_NAMES[when] : rangeInWords(when);
};
