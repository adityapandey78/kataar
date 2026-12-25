import type { Told } from '@/common/types/components';
import type { DayRange } from '@/common/types/helpers';
import type { PeriodName } from '@/modules/money/constants/period';
import type { Report } from '@/modules/money/types/services';

/** `look`: they have to look at Payouts before they do anything else. */
export type NotTaken = Told & { look?: boolean };

export type Problems<T> = Partial<Record<keyof T, string>>;

export type Day = Report['days'][number];

export interface Stroke {
  /** The first day it stands for. */
  day: string;
  tickets: number;
  /** "Sat 10 Jan: 42 tickets, ₹37,800 sold" */
  sentence: string;
}

export interface ReportFilters {
  period: PeriodName | DayRange;
  eventId: string | null;
}
