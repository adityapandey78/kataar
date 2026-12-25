import { REPORT_REASON, type ReportReason } from '@kataar/shared';
import { ApiError, isUnanswered, messageOf } from '@/common/services/api';

/** What the API is sent. */
export interface Report {
  reason: ReportReason;
  details?: string;
  email?: string;
}

export const REASONS: Readonly<Record<ReportReason, { name: string; help?: string }>> = {
  [REPORT_REASON.NOT_REAL]: {
    name: 'It is not real',
    help: 'The organizer, the artist or the venue does not know about it.',
  },
  [REPORT_REASON.WRONG_DETAILS]: {
    name: 'The details are wrong',
    help: 'Date, place, price or description.',
  },
  [REPORT_REASON.MY_WORK]: { name: 'It uses my picture or name' },
  [REPORT_REASON.NOT_ALLOWED]: { name: 'It is not allowed or not safe' },
  [REPORT_REASON.WRONG_CATEGORY]: { name: 'It is in the wrong category' },
};

/** What they typed stays, so all that is missing is another press. */
export const whyNotSent = (error: unknown): string => {
  if (isUnanswered(error)) {
    return 'We could not tell whether it was sent. Send it again: two are better than none.';
  }
  // It says how long to wait, and where to write meanwhile
  if (error instanceof ApiError && error.status === 429) {
    return messageOf(error);
  }
  return 'Your report was not sent. What you typed is still here. Try again.';
};
