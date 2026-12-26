import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from '@/common/services/api';
import type { ToastContent } from '@/common/types/helpers';
import {
  changeAccountMessages,
  noAccountNotice,
  changeAccountProblem,
  setUpProblem,
} from '@/modules/money/helpers/money-messages';

const refused = (reason?: string) => new ApiError(422, 'payout_account.refused', 'x', { reason });

describe('bank details that were not taken', () => {
  it('says what Razorpay said, which account stays, and that payouts wait all the same', () => {
    expect(changeAccountProblem(refused('Invalid IFSC'), '1190')).toEqual({
      title: 'Bank account not changed',
      text: 'Razorpay said: Invalid IFSC. The account ending 1190 stays in use, but no payout leaves for 24 hours. Correct the details and send them again.',
    });
    expect(changeAccountProblem(refused(), '1190').text).toMatch(/^Razorpay gave no reason\. /);
  });

  it('does not talk about waiting payouts when there was no account before', () => {
    expect(setUpProblem(refused('Invalid PAN'))).toEqual({
      title: 'Bank details not sent',
      text: 'Razorpay said: Invalid PAN. Correct the details and send them again.',
    });
  });

  it('sends whoever got no answer to look first, since a second account would be a mistake', () => {
    for (const problem of [
      setUpProblem(new NetworkError(true)),
      changeAccountProblem(new NetworkError(true), '1190'),
    ]) {
      expect(problem).toMatchObject({ title: 'We could not tell', mustCheckPayouts: true });
    }
  });

  it('says in the toast which account it is now', () => {
    const { success, failure } = changeAccountMessages('4821', '1190');
    expect(success).toMatchObject({ text: 'Payouts will go to the account ending 4821' });
    const failureText = (refusal: ApiError) =>
      (failure as (refusal: ApiError) => ToastContent)(refusal).text;
    expect(failureText(refused('Invalid IFSC'))).toBe(
      'Still the account ending 1190. Payouts wait 24 hours.',
    );
    // Stopped before payouts were paused
    expect(failureText(new ApiError(403, 'auth.forbidden', 'x'))).toBe(
      'Still the account ending 1190',
    );
    // Razorpay may have taken it before it went silent
    expect(failureText(new ApiError(502, 'payouts.provider_unavailable', 'x'))).toBe(
      'Razorpay is not answering. Payouts wait 24 hours.',
    );
  });
});

describe('the notice about a missing account', () => {
  it('names the money that waits, and who can do something about it', () => {
    expect(noAccountNotice(8_430_000, 'Rang Bhavan', true).text).toMatch(
      /^₹84,300 is waiting for you\./,
    );
    expect(noAccountNotice(8_430_000, 'Rang Bhavan', false).text).toMatch(
      /^₹84,300 is waiting, and stays with Rang Bhavan\. Only an owner/,
    );
  });

  it('names no money while there is none', () => {
    expect(noAccountNotice(0, 'Rang Bhavan', true).text).toMatch(
      /^Money from ticket sales can leave 2 days after/,
    );
    expect(noAccountNotice(-500, 'Rang Bhavan', false).text).toMatch(/^Only an owner/);
  });
});
