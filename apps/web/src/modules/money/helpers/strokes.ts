import { addDays, type DayRange, daysIn, weekday } from '@/common/helpers/calendar';
import { formatDay, formatMoney, plural } from '@/common/helpers/format';
import type { Report } from '@/modules/money/services/report-api';

type Day = Report['days'][number];

export interface Stroke {
  /** The first day it stands for. */
  day: string;
  tickets: number;
  /** "Sat 10 Jan: 42 tickets, ₹37,800 sold" */
  sentence: string;
}

/** More days than this are drawn by week. */
const MOST_DAYS = 92;

export const dayName = (day: string) => formatDay(`${day}T00:00:00Z`, 'UTC');

/** A stroke for every day of the period, or for every week of a long one, also those without a sale. */
export const strokesOf = (days: Day[], range: DayRange): Stroke[] => {
  const weekly = daysIn(range) > MOST_DAYS;
  const step = weekly ? 7 : 1;
  const startOf = (day: string) => (weekly ? addDays(day, -weekday(day)) : day);
  const sold = Map.groupBy(days, ({ day }) => startOf(day));
  const strokes: Stroke[] = [];
  for (let day = startOf(range.from); day <= range.to; day = addDays(day, step)) {
    const parts = sold.get(day) ?? [];
    const tickets = parts.reduce((sum, part) => sum + part.tickets, 0);
    strokes.push({
      day,
      tickets,
      sentence: `${weekly ? `Week from ${dayName(day)}` : dayName(day)}: ${[plural(tickets, 'ticket'), ...moneyOf(parts)].join(', ')}`,
    });
  }
  return strokes;
};

/** Each currency on its own: they are never added together. */
const moneyOf = (parts: Day[]): string[] =>
  [...Map.groupBy(parts, ({ currency }) => currency)].flatMap(([currency, group]) => {
    const sales = group.reduce((sum, { salesMinor }) => sum + salesMinor, 0);
    const refunded = group.reduce((sum, { refundedMinor }) => sum + refundedMinor, 0);
    return [
      ...(sales > 0 ? [`${formatMoney(sales, currency)} sold`] : []),
      ...(refunded > 0 ? [`${formatMoney(refunded, currency)} refunded`] : []),
    ];
  });

/** Where the best day stands. The first of several. */
export const bestOf = (strokes: Stroke[]): number =>
  strokes.reduce((best, { tickets }, i) => (tickets > strokes[best]!.tickets ? i : best), 0);
