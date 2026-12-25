import { addDays, addMonths, type DayRange, readRange } from '@/common/helpers/calendar';
import { PERIOD, type PeriodName } from '@/modules/money/constants/period';

/** The first is what an address without a period means. */
export const PERIODS = [
  { value: PERIOD.LAST_30_DAYS, label: 'Last 30 days' },
  { value: PERIOD.LAST_7_DAYS, label: 'Last 7 days' },
  { value: PERIOD.THIS_MONTH, label: 'This month' },
  { value: PERIOD.LAST_MONTH, label: 'Last month' },
] as const;

export interface ReportFilters {
  period: PeriodName | DayRange;
  eventId: string | null;
}

/** What the address asks for. Anything it may not ask for is left out. */
export const readReport = (address: URLSearchParams): ReportFilters => ({
  period:
    readRange(address.get('from'), address.get('to')) ??
    PERIODS.find(({ value }) => value === address.get('period'))?.value ??
    PERIODS[0].value,
  eventId: address.get('eventId') || null,
});

export const reportPath = ({ period, eventId }: ReportFilters): string => {
  const address = new URLSearchParams(typeof period === 'string' ? { period } : { ...period });
  if (period === PERIODS[0].value) {
    address.delete('period');
  }
  if (eventId) {
    address.set('eventId', eventId);
  }
  return `/dashboard/money/report${address.size > 0 ? `?${address}` : ''}`;
};

export const daysOf = (period: PeriodName | DayRange, today: string): DayRange => {
  if (typeof period !== 'string') {
    return period;
  }
  const first = `${today.slice(0, 7)}-01`;
  switch (period) {
    case PERIOD.LAST_7_DAYS:
      return { from: addDays(today, -6), to: today };
    case PERIOD.LAST_30_DAYS:
      return { from: addDays(today, -29), to: today };
    case PERIOD.THIS_MONTH:
      return { from: first, to: today };
    case PERIOD.LAST_MONTH:
      return { from: addMonths(first, -1), to: addDays(first, -1) };
  }
};
