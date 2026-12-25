/** Mails that the worker writes and sends (`common/mail/queue-mail.ts`), by whom they go to. */
export const MAIL_KINDS = {
  /** `SUPPORT_EMAIL`. */
  kataar: ['kataar.store_waiting', 'kataar.store_changed', 'kataar.report'],
  owners: [
    'store.checking',
    'store.approved',
    'store.not_yet',
    'event.taken_off',
    'event.back_on',
    'event.stopped',
    'event.open_again',
    'event.moved',
  ],
  /** One mail for each person. */
  holder: ['holder.stopped', 'holder.goes_ahead', 'holder.moved', 'holder.date_cancelled'],
  /** One mail for each person who wants to hear that places are back. */
  waiter: ['waiter.places_back'],
  reporter: ['report.answered'],
} as const;
export type MailKind = (typeof MAIL_KINDS)[keyof typeof MAIL_KINDS][number];
export type OwnersMailKind = (typeof MAIL_KINDS)['owners'][number];
export type HolderMailKind = (typeof MAIL_KINDS)['holder'][number];
/** About one person and one event. */
export type PersonMailKind = (typeof MAIL_KINDS)['holder' | 'waiter'][number];
