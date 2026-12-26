import {
  HOUR_MS,
  canPayOut,
  MIN_PAYOUT_MINOR,
  PAYOUT_ACCOUNT_STATUS,
  PAYOUT_COOLING_HOURS,
  PAYOUT_CURRENCY,
} from '@kataar/shared';
import { INDIA_TIME_ZONE } from '@/common/constants/time';
import { formatDayTime, formatMoney } from '@/common/helpers/format';
import { formatPayoutDay } from '@/common/helpers/payout-day';
import type { PayoutAccount, Payouts } from '@/modules/money/types/services';

export const formatRupees = (minor: number) => formatMoney(minor, PAYOUT_CURRENCY);
const sumAmounts = (rows: { amountMinor: number }[]) =>
  rows.reduce((sum, { amountMinor }) => sum + amountMinor, 0);

/** New bank details get no payout before this. */
const getCoolingEnd = ({ changedAt }: PayoutAccount) =>
  new Date(new Date(changedAt).getTime() + PAYOUT_COOLING_HOURS * HOUR_MS);
export const isCoolingDown = (account: PayoutAccount, now: string) =>
  getCoolingEnd(account) > new Date(now);
export const coolingEndsText = (account: PayoutAccount) =>
  formatDayTime(getCoolingEnd(account).toISOString(), INDIA_TIME_ZONE);

export const payoutSummary = (
  payouts: Pick<Payouts, 'now' | 'account' | 'upcoming'>,
): { amountMinor: number; text: string } => ({
  amountMinor: sumAmounts(payouts.upcoming),
  text: summaryText(payouts),
});

const summaryText = ({
  now,
  account,
  upcoming,
}: Pick<Payouts, 'now' | 'account' | 'upcoming'>): string => {
  // What Kataar holds back leaves later than it says, but refunds of it are taken off all the same
  const payable = upcoming.filter((row) => canPayOut(row.stopped, row.amountMinor));
  const dueMinor = sumAmounts(payable.filter(({ payableAt }) => payableAt <= now));

  if (sumAmounts(upcoming) < 0) {
    return 'Refunds came after these events were paid out. Your next sales cover this first.';
  }
  if (!account) {
    return dueMinor > 0
      ? `${formatRupees(dueMinor)} is ready, but there is no bank account to send it to.`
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
  if (isCoolingDown(account, now)) {
    return `The bank details are new, so nothing leaves before ${coolingEndsText(account)}.`;
  }
  if (dueMinor >= MIN_PAYOUT_MINOR) {
    return `${formatRupees(dueMinor)} goes with the next payout. They are made every morning.`;
  }
  if (dueMinor > 0) {
    return `${formatRupees(dueMinor)} waits until at least ${formatRupees(MIN_PAYOUT_MINOR)} is due.`;
  }
  const next = payable.find(({ payableAt }) => payableAt > now);
  return next
    ? `Nothing is due yet. The first of it can leave from ${formatPayoutDay(next.payableAt)}.`
    : 'Nothing is due yet.';
};
