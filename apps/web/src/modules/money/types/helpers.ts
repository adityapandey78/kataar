import type { NoticeContent } from '@/common/types/components';
import type { DayRange } from '@/common/types/helpers';
import type { PeriodName } from '@/modules/money/constants/period';
import type { Report } from '@/modules/money/types/services';

export type AccountProblem = NoticeContent & {
  mustCheckPayouts?: boolean;
};

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

export type DaySales = Report['days'][number];

export interface Stroke {
  day: string;
  tickets: number;
  /** "Sat 10 Jan: 42 tickets, ₹37,800 sold" */
  sentence: string;
}

export interface ReportFilters {
  period: PeriodName | DayRange;
  eventId: string | null;
}
