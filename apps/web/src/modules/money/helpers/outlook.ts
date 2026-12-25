import {
  mayLeave,
  MIN_PAYOUT_MINOR,
  PAYOUT_ACCOUNT_STATUS,
  PAYOUT_COOLING_HOURS,
  PAYOUT_CURRENCY,
} from '@kataar/shared';
import { formatDayTime, formatMoney } from '@/common/helpers/format';
import { PAYOUT_ZONE, payoutDay } from '@/common/helpers/payout-day';
import type { Account, Payouts } from '@/modules/money/services/payouts-api';

const HOUR_MS = 3_600_000;

const rupees = (minor: number) => formatMoney(minor, PAYOUT_CURRENCY);
const total = (rows: { amountMinor: number }[]) =>
  rows.reduce((sum, { amountMinor }) => sum + amountMinor, 0);

/** When a payout may go to bank details given at `changedAt`. */
export const coolingEnds = ({ changedAt }: Account) =>
  new Date(new Date(changedAt).getTime() + PAYOUT_COOLING_HOURS * HOUR_MS);
export const isCooling = (account: Account, now: string) => coolingEnds(account) > new Date(now);
export const coolingEndsText = (account: Account) =>
  formatDayTime(coolingEnds(account).toISOString(), PAYOUT_ZONE);

/** What is not paid out yet, and the one thing worth knowing about it. */
export const outlook = ({
  now,
  account,
  upcoming,
}: Pick<Payouts, 'now' | 'account' | 'upcoming'>): { amountMinor: number; text: string } => {
  const amountMinor = total(upcoming);
  // What Kataar holds back leaves later than it says, but refunds of it are taken off all the same
  const free = upcoming.filter((row) => mayLeave(row.stopped, row.amountMinor));
  const due = total(free.filter(({ payableAt }) => payableAt <= now));

  const textFor = (): string => {
    if (amountMinor < 0) {
      return 'Refunds came after these events were paid out. Your next sales cover this first.';
    }
    if (!account) {
      return due > 0
        ? `${rupees(due)} is ready, but there is no bank account to send it to.`
        : 'Add a bank account before the first event is due.';
    }
    switch (account.status) {
      case PAYOUT_ACCOUNT_STATUS.CHECKING:
        return 'Payouts start once Razorpay has checked your details.';
      case PAYOUT_ACCOUNT_STATUS.NEEDS_ATTENTION:
        return 'Nothing can leave until your bank details are put right.';
      case PAYOUT_ACCOUNT_STATUS.ACTIVE:
        break;
    }
    if (isCooling(account, now)) {
      return `The bank details are new, so nothing leaves before ${coolingEndsText(account)}.`;
    }
    if (due >= MIN_PAYOUT_MINOR) {
      return `${rupees(due)} goes with the next payout. They are made every morning.`;
    }
    if (due > 0) {
      return `${rupees(due)} waits until at least ${rupees(MIN_PAYOUT_MINOR)} is due.`;
    }
    const next = free.find(({ payableAt }) => payableAt > now);
    return next
      ? `Nothing is due yet. The first of it can leave from ${payoutDay(next.payableAt)}.`
      : 'Nothing is due yet.';
  };
  return { amountMinor, text: textFor() };
};
