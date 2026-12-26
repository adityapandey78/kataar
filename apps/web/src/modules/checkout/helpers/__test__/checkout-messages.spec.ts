import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from '@/common/services/api';
import {
  paymentMessages,
  purchaseMessages,
  releaseMessages,
  toOrderProblem,
  toPaymentProblem,
} from '@/modules/checkout/helpers/checkout-messages';

const FIRST_TRY = { isFree: false, mayHavePaidBefore: false };

describe('why a payment did not begin', () => {
  it('sends whoever was signed out to sign in, and says that the tickets wait', () => {
    expect(toPaymentProblem(new ApiError(401, 'auth.unauthorized', ''), FIRST_TRY)).toMatchObject({
      title: 'You have been signed out',
      needsSignIn: true,
      text: expect.stringContaining('stay held until your time runs out'),
    });
  });

  it('tells a payment company that is down from a store that has none', () => {
    const title = (status: number) =>
      toPaymentProblem(new ApiError(status, 'payments.provider_unavailable', ''), FIRST_TRY).title;
    expect(title(502)).toBe('Razorpay is not answering');
    expect(title(422)).toBe('This store cannot take payments now');
  });

  it('does not say that nothing was done about free tickets when no answer came', () => {
    expect(toPaymentProblem(new NetworkError(true), { ...FIRST_TRY, isFree: true })).toMatchObject({
      title: 'We could not tell',
    });
    // Nobody pays before the window is open
    expect(toPaymentProblem(new NetworkError(true), FIRST_TRY)).toMatchObject({
      title: 'The payment window did not open',
      text: expect.stringContaining('Nothing was charged'),
    });
  });

  it.each([
    new NetworkError(true),
    new ApiError(502, 'payments.provider_unavailable', ''),
    new ApiError(422, 'payments.provider_unavailable', ''),
    new ApiError(502, 'payments.provider_refused', ''),
  ])('never says that nothing was charged to whoever had the window open before: %s', (failure) => {
    const { title, text } = toPaymentProblem(failure, { isFree: false, mayHavePaidBefore: true });
    expect(title).toBe('No payment has reached us');
    expect(text).toContain('If money left your account, wait here and do not pay again.');
    expect(JSON.stringify(paymentMessages(true))).not.toContain('Nothing was charged');
    expect(JSON.stringify(paymentMessages(false))).toContain('Nothing was charged');
  });

  it('leaves the words of any other refusal alone', () => {
    expect(toPaymentProblem(new ApiError(409, 'hold.expired', 'Time ran out.'), FIRST_TRY)).toEqual(
      {
        text: 'Time ran out.',
      },
    );
  });
});

it('says under which address an order was looked for', () => {
  expect(
    toOrderProblem(new ApiError(404, 'not_found', 'Hold not found'), 'asha@example.com'),
  ).toMatchObject({
    title: 'We could not find this order',
    text: expect.stringContaining('You are signed in as asha@example.com'),
  });
  expect(toOrderProblem(new ApiError(401, null, ''), 'asha@example.com')).toMatchObject({
    needsSignIn: true,
  });
});

it('counts the tickets that were bought and let go', () => {
  const successText = ({ success }: { success: unknown }) => (success as { text: string }).text;
  expect([1, 2].map((count) => successText(purchaseMessages('Opening Night', count)))).toEqual([
    'You are in: Opening Night',
    '2 tickets are yours: Opening Night',
  ]);
  expect(successText(releaseMessages('Opening Night', 1, true))).toBe(
    'You let 1 ticket go. It is back on sale.',
  );
  expect(successText(releaseMessages('Opening Night', 2, true))).toBe(
    'You let 2 tickets go. They are back on sale.',
  );
  expect(successText(releaseMessages('Opening Night', 2, false))).toBe('You let 2 tickets go.');
});
