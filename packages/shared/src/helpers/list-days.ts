import type { DiscoveredDay } from '../contracts/discover.ts';

/** `ofDay` is how many match on that day. */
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
