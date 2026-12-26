import { addDays, countDays, weekday } from '@/common/helpers/calendar';
import { formatMoney, plural, formatCalendarDay } from '@/common/helpers/format';
import type { DayRange } from '@/common/types/helpers';
import type { DaySales, Stroke } from '@/modules/money/types/helpers';

/** More days than this are drawn by week. */
const MAX_DAILY_STROKES = 92;

export const toStrokes = (days: DaySales[], range: DayRange): Stroke[] => {
  const isWeekly = countDays(range) > MAX_DAILY_STROKES;
  const toFirstDay = (day: string) => (isWeekly ? addDays(day, -weekday(day)) : day);
  const salesByStroke = Map.groupBy(days, ({ day }) => toFirstDay(day));
  const strokes: Stroke[] = [];
  for (let day = toFirstDay(range.from); day <= range.to; day = addDays(day, isWeekly ? 7 : 1)) {
    const sales = salesByStroke.get(day) ?? [];
    const tickets = sales.reduce((sum, sale) => sum + sale.tickets, 0);
    const when = isWeekly ? `Week from ${formatCalendarDay(day)}` : formatCalendarDay(day);
    const what = [plural(tickets, 'ticket'), ...salesTexts(sales)].join(', ');
    strokes.push({ day, tickets, sentence: `${when}: ${what}` });
  }
  return strokes;
};

/** Each currency on its own: they are never added together. */
const salesTexts = (sales: DaySales[]): string[] =>
  [...Map.groupBy(sales, ({ currency }) => currency)].flatMap(([currency, group]) => {
    const soldMinor = group.reduce((sum, { salesMinor }) => sum + salesMinor, 0);
    const refundedMinor = group.reduce((sum, day) => sum + day.refundedMinor, 0);
    return [
      ...(soldMinor > 0 ? [`${formatMoney(soldMinor, currency)} sold`] : []),
      ...(refundedMinor > 0 ? [`${formatMoney(refundedMinor, currency)} refunded`] : []),
    ];
  });

export const findBestStroke = (strokes: Stroke[]): number =>
  strokes.reduce((best, { tickets }, i) => (tickets > strokes[best]!.tickets ? i : best), 0);
