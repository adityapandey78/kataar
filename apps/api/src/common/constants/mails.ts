import type { ValueOf } from '@kataar/shared';

/** Mails that the worker writes and sends (`common/mail/queue-mail.ts`). */
export const MAIL_KIND = {
  KATAAR_STORE_WAITING: 'kataar.store_waiting',
  KATAAR_STORE_CHANGED: 'kataar.store_changed',
  KATAAR_REPORT: 'kataar.report',
  STORE_CHECKING: 'store.checking',
  STORE_APPROVED: 'store.approved',
  STORE_NOT_YET: 'store.not_yet',
  EVENT_TAKEN_OFF: 'event.taken_off',
  EVENT_BACK_ON: 'event.back_on',
  EVENT_STOPPED: 'event.stopped',
  EVENT_OPEN_AGAIN: 'event.open_again',
  EVENT_MOVED: 'event.moved',
  HOLDER_STOPPED: 'holder.stopped',
  HOLDER_GOES_AHEAD: 'holder.goes_ahead',
  HOLDER_MOVED: 'holder.moved',
  HOLDER_DATE_CANCELLED: 'holder.date_cancelled',
  WAITER_PLACES_BACK: 'waiter.places_back',
  REPORT_ANSWERED: 'report.answered',
} as const;
export type MailKind = ValueOf<typeof MAIL_KIND>;

/** By whom they go to. */
export const MAIL_KINDS = {
  /** `SUPPORT_EMAIL`. */
  kataar: [MAIL_KIND.KATAAR_STORE_WAITING, MAIL_KIND.KATAAR_STORE_CHANGED, MAIL_KIND.KATAAR_REPORT],
  owners: [
    MAIL_KIND.STORE_CHECKING,
    MAIL_KIND.STORE_APPROVED,
    MAIL_KIND.STORE_NOT_YET,
    MAIL_KIND.EVENT_TAKEN_OFF,
    MAIL_KIND.EVENT_BACK_ON,
    MAIL_KIND.EVENT_STOPPED,
    MAIL_KIND.EVENT_OPEN_AGAIN,
    MAIL_KIND.EVENT_MOVED,
  ],
  /** One mail for each person. */
  holder: [
    MAIL_KIND.HOLDER_STOPPED,
    MAIL_KIND.HOLDER_GOES_AHEAD,
    MAIL_KIND.HOLDER_MOVED,
    MAIL_KIND.HOLDER_DATE_CANCELLED,
  ],
  /** One mail for each person who wants to hear that places are back. */
  waiter: [MAIL_KIND.WAITER_PLACES_BACK],
  reporter: [MAIL_KIND.REPORT_ANSWERED],
} as const;
export type OwnersMailKind = (typeof MAIL_KINDS)['owners'][number];
export type HolderMailKind = (typeof MAIL_KINDS)['holder'][number];
/** About one person and one event. */
export type PersonMailKind = (typeof MAIL_KINDS)['holder' | 'waiter'][number];
