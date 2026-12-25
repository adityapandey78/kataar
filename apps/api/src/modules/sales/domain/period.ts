import { REPORT_ERROR, startOfIndiaDay } from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';

/** A whole leap year, both ends included. */
const MAX_REPORT_DAYS = 366;

/** From `start` until just before `end`. */
export interface Period {
  start: Date;
  end: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const invalid = (message: string) => new DomainError(REPORT_ERROR.PERIOD_INVALID, message);

const startOf = (day: string): number => {
  const start = startOfIndiaDay(day).getTime();
  // JavaScript takes 31 February for 3 March
  if (Number.isNaN(start) || !new Date(`${day}T00:00:00Z`).toISOString().startsWith(day)) {
    throw invalid(`${day} is not a date`);
  }
  return start;
};

/** The moments between two days in India, both included. */
export const periodOf = ({ from, to }: { from: string; to: string }): Period => {
  const start = startOf(from);
  const end = startOf(to) + DAY_MS;
  if (end <= start) {
    throw invalid('The first day comes after the last');
  }
  if (end - start > MAX_REPORT_DAYS * DAY_MS) {
    throw invalid(`Choose at most ${MAX_REPORT_DAYS} days`);
  }
  return { start: new Date(start), end: new Date(end) };
};
