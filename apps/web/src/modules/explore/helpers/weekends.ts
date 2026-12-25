import { addDays, weekday } from '@/common/helpers/calendar';
import type { DayGroup } from '@/modules/explore/types/helpers';

const [SATURDAY, SUNDAY] = [5, 6];

/** People go out on a weekend, whichever of its two days. What is on in the week stands under its day. */
export const byWeekend = (groups: DayGroup[]): DayGroup[] => {
  const found: DayGroup[] = [];
  for (const group of groups) {
    const { day, events } = group;
    if (day === null || weekday(day) < SATURDAY) {
      found.push(group);
      continue;
    }
    const saturday = weekday(day) === SUNDAY ? addDays(day, -1) : day;
    const last = found.at(-1);
    if (last?.day === saturday) {
      last.events = [...last.events, ...events];
    } else {
      found.push({ day: saturday, isWeekend: true, events, all: null });
    }
  }
  return found;
};
