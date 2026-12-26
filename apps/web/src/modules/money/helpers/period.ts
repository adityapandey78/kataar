import { ROUTE } from '@/common/constants/routes';
import { addDays, addMonths, parseRange } from '@/common/helpers/calendar';
import { pathWithQuery } from '@/common/helpers/query-string';
import type { DayRange } from '@/common/types/helpers';
import { PERIOD, type PeriodName } from '@/modules/money/constants/period';
import type { ReportFilters } from '@/modules/money/types/helpers';

export const PERIOD_OPTIONS = [
  { value: PERIOD.LAST_30_DAYS, label: 'Last 30 days' },
  { value: PERIOD.LAST_7_DAYS, label: 'Last 7 days' },
  { value: PERIOD.THIS_MONTH, label: 'This month' },
  { value: PERIOD.LAST_MONTH, label: 'Last month' },
] as const;
export const DEFAULT_PERIOD = PERIOD.LAST_30_DAYS;

export const parseReportFilters = (address: URLSearchParams): ReportFilters => ({
  period:
    parseRange(address.get('from'), address.get('to')) ??
    PERIOD_OPTIONS.find(({ value }) => value === address.get('period'))?.value ??
    DEFAULT_PERIOD,
  eventId: address.get('eventId') || null,
});

export const reportPath = ({ period, eventId }: ReportFilters): string =>
  pathWithQuery(ROUTE.MONEY_REPORT, {
    ...(typeof period === 'string' ? { period: period !== DEFAULT_PERIOD && period } : period),
    eventId,
  });

export const getPeriodDays = (period: PeriodName | DayRange, today: string): DayRange => {
  if (typeof period !== 'string') {
    return period;
  }
  const firstOfMonth = `${today.slice(0, 7)}-01`;
  switch (period) {
    case PERIOD.LAST_7_DAYS:
      return { from: addDays(today, -6), to: today };
    case PERIOD.LAST_30_DAYS:
      return { from: addDays(today, -29), to: today };
    case PERIOD.THIS_MONTH:
      return { from: firstOfMonth, to: today };
    case PERIOD.LAST_MONTH:
      return { from: addMonths(firstOfMonth, -1), to: addDays(firstOfMonth, -1) };
  }
};
