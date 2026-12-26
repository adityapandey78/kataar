import { describe, expect, it } from 'vitest';
import { payoutSummary } from '@/modules/money/helpers/payout-summary';
import type { PayoutAccount } from '@/modules/money/types/services';

const now = '2027-01-10T04:00:00.000Z';
const owed = (amountMinor: number, payableAt = '2027-01-09T04:00:00.000Z') => ({
  amountMinor,
  payableAt,
  stopped: false,
  event: { id: 'e', name: 'E', startsAt: payableAt, timezone: 'Asia/Kolkata' },
});
const later = (amountMinor: number) => owed(amountMinor, '2027-01-16T04:00:00.000Z');
const account = (
  status: PayoutAccount['status'],
  changedAt = '2027-01-01T04:00:00.000Z',
): PayoutAccount => ({
  status,
  changedAt,
  holderName: 'Meera',
  accountLast4: '5678',
});

describe('the payout summary', () => {
  it.each([
    ['refunds after a payout', account('active'), [owed(-50_000)], /^Refunds came after/],
    [
      'money due and nowhere to send it',
      null,
      [owed(50_000), later(20_000)],
      /^₹500 is ready, but there is no bank account/,
    ],
    ['no account, nothing due', null, [later(20_000)], /^Add a bank account/],
    ['an account being checked', account('checking'), [owed(50_000)], /^Payouts start once/],
    [
      'an account that needs work',
      account('needs_attention'),
      [owed(50_000)],
      /^Nothing can leave/,
    ],
    [
      'details given an hour ago',
      account('active', '2027-01-10T03:00:00.000Z'),
      [owed(50_000)],
      /nothing leaves before Mon 11 Jan, 8:30 am\.$/,
    ],
    [
      'money due',
      account('active'),
      [owed(50_000), owed(-10_000), later(9_900)],
      /^₹400 goes with the next payout/,
    ],
    [
      'too little due',
      account('active'),
      [owed(9_999)],
      /^₹99\.99 waits until at least ₹100 is due/,
    ],
    ['nothing due yet', account('active'), [later(50_000)], /can leave from Sat 16 Jan\.$/],
    ['nothing at all', account('active'), [], /^Nothing is due yet\.$/],
  ])('%s', (_name, payoutAccount, upcoming, text) => {
    expect(payoutSummary({ now, account: payoutAccount, upcoming }).text).toMatch(text);
  });

  it('does not promise what Kataar holds back', () => {
    const held = { ...owed(50_000), stopped: true };
    expect(
      payoutSummary({ now, account: account('active'), upcoming: [held, owed(20_000)] }),
    ).toEqual({
      amountMinor: 70_000,
      text: '₹200 goes with the next payout. They are made every morning.',
    });
    expect(payoutSummary({ now, account: account('active'), upcoming: [held] }).text).toBe(
      'Nothing is due yet.',
    );
  });

  it('adds up everything not paid out, due or not', () => {
    expect(
      payoutSummary({ now, account: null, upcoming: [owed(50_000), owed(-10_000), later(9_900)] })
        .amountMinor,
    ).toBe(49_900);
  });
});
