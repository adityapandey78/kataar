import type { DiscoveredDay } from '@kataar/shared';

/** The days that a page of events in their order goes through. `ofDay` is how many match on that day. */
export const summarizeDays = (page: { day: string | null; ofDay: number }[]): DiscoveredDay[] => {
  const days: DiscoveredDay[] = [];
  for (const { day, ofDay } of page) {
    const lastDay = days.at(-1);
    if (lastDay?.day === day) {
      lastDay.shown++;
    } else {
      days.push({ day, shown: 1, events: ofDay });
    }
  }
  return days;
};
