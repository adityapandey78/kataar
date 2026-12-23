import { MIN_PAYOUT_MINOR, PAYOUT_COOLING_HOURS, PAYOUT_CURRENCY } from '@kataar/shared';
import { formatDay, formatDayTime, formatMoney } from '@/common/helpers/format';
import type { Account, Payouts } from '@/modules/money/services/payouts-api';

/** Payouts are made by the clock in India. */
const ZONE = 'Asia/Kolkata';
const HOUR_MS = 3_600_000;

const rupees = (minor: number) => formatMoney(minor, PAYOUT_CURRENCY);
const total = (rows: { amountMinor: number }[]) => rows.reduce((sum, { amountMinor }) => sum + amountMinor, 0);

export const payoutDay = (iso: string) => formatDay(iso, ZONE);

/** When a payout may go to bank details given at `changedAt`. */
export const coolingEnds = ({ changedAt }: Account) => new Date(new Date(changedAt).getTime() + PAYOUT_COOLING_HOURS * HOUR_MS);
export const isCooling = (account: Account, now: string) => coolingEnds(account) > new Date(now);
export const coolingEndsText = (account: Account) => formatDayTime(coolingEnds(account).toISOString(), ZONE);

/** What is not paid out yet, and the one thing worth knowing about it. */
export function outlook({ now, account, upcoming }: Pick<Payouts, 'now' | 'account' | 'upcoming'>): { amountMinor: number; text: string } {
  const amountMinor = total(upcoming);
  const due = total(upcoming.filter(({ payableAt }) => payableAt <= now));
  return { amountMinor, text: textFor() };

  function textFor(): string {
    if (amountMinor < 0) return 'Refunds came after these events were paid out. Your next sales cover this first.';
    if (!account) return due > 0 ? `${rupees(due)} is ready, but there is no bank account to send it to.` : 'Add a bank account before the first event is due.';
    switch (account.status) {
      case 'checking':
        return 'Payouts start once Razorpay has checked your details.';
      case 'needs_attention':
        return 'Nothing can leave until your bank details are put right.';
      case 'active':
        break;
    }
    if (isCooling(account, now)) return `The bank details are new, so nothing leaves before ${coolingEndsText(account)}.`;
    if (due >= MIN_PAYOUT_MINOR) return `${rupees(due)} goes with the next payout. They are made every morning.`;
    if (due > 0) return `${rupees(due)} waits until at least ${rupees(MIN_PAYOUT_MINOR)} is due.`;
    const next = upcoming.find(({ payableAt }) => payableAt > now);
    return next ? `Nothing is due yet. The first of it can leave from ${payoutDay(next.payableAt)}.` : 'Nothing is due yet.';
  }
}
