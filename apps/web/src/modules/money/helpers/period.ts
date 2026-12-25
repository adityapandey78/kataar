import { addDays, addMonths, type DayRange, readRange } from '@/common/helpers/calendar';

/** The first is what an address without a period means. */
export const PERIODS = [
  { value: 'last-30', label: 'Last 30 days' },
  { value: 'last-7', label: 'Last 7 days' },
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
] as const;
export type PeriodName = (typeof PERIODS)[number]['value'];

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
    case 'last-7':
      return { from: addDays(today, -6), to: today };
    case 'last-30':
      return { from: addDays(today, -29), to: today };
    case 'this-month':
      return { from: first, to: today };
    case 'last-month':
      return { from: addMonths(first, -1), to: addDays(first, -1) };
  }
};
