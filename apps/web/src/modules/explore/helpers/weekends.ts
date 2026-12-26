import { addDays, weekday } from '@/common/helpers/calendar';
import { SATURDAY, SUNDAY } from '@/modules/explore/constants/weekdays';
import type { DayGroup } from '@/modules/explore/types/helpers';

/** People go out on a weekend, whichever of its two days. What is on in the week stays under its day. */
export const mergeWeekends = (groups: DayGroup[]): DayGroup[] => {
  const merged: DayGroup[] = [];
  for (const group of groups) {
    const { day, events } = group;
    if (day === null || weekday(day) < SATURDAY) {
      merged.push(group);
      continue;
    }
    const saturday = weekday(day) === SUNDAY ? addDays(day, -1) : day;
    const previous = merged.at(-1);
    if (previous?.day === saturday) {
      previous.events = [...previous.events, ...events];
    } else {
      merged.push({ day: saturday, isWeekend: true, events, totalCount: null });
    }
  }
  return merged;
};
