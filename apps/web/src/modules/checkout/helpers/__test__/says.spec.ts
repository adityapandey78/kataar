import { describe, expect, it } from 'vitest';
import { ApiError, NoAnswer } from '@/common/services/api';
import { boughtSays, letGoSays, whyNoOrder, whyNotPaid } from '@/modules/checkout/helpers/says';

describe('why a payment did not begin', () => {
  it('sends whoever was signed out to sign in, and says that the tickets wait', () => {
    expect(whyNotPaid(new ApiError(401, 'auth.unauthorized', ''), false)).toMatchObject({
      title: 'You have been signed out',
      signIn: true,
      text: expect.stringContaining('stay held until your time runs out'),
    });
  });

  it('tells a payment company that is down from a store that has none', () => {
    const title = (status: number) =>
      whyNotPaid(new ApiError(status, 'payments.provider_unavailable', ''), false).title;
    expect(title(502)).toBe('Razorpay is not answering');
    expect(title(422)).toBe('This store cannot take payments now');
  });

  it('does not say that nothing was done about free tickets when no answer came', () => {
    expect(whyNotPaid(new NoAnswer(true), true)).toMatchObject({ title: 'We could not tell' });
    // Nobody pays before the window is open
    expect(whyNotPaid(new NoAnswer(true), false)).toMatchObject({
      title: 'The payment window did not open',
      text: expect.stringContaining('Nothing was charged'),
    });
  });

  it('leaves the words of any other refusal alone', () => {
    expect(whyNotPaid(new ApiError(409, 'hold.expired', 'Time ran out.'), false)).toEqual({
      text: 'Time ran out.',
    });
  });
});

it('says under which address an order was looked for', () => {
  expect(
    whyNoOrder(new ApiError(404, 'not_found', 'Hold not found'), 'asha@example.com'),
  ).toMatchObject({
    title: 'We could not find this order',
    text: expect.stringContaining('You are signed in as asha@example.com'),
  });
  expect(whyNoOrder(new ApiError(401, null, ''), 'asha@example.com')).toMatchObject({
    signIn: true,
  });
});

it('counts the tickets that were bought and let go', () => {
  const words = ({ done }: { done: unknown }) => (done as { words: string }).words;
  expect([1, 2].map((count) => words(boughtSays('Opening Night', count)))).toEqual([
    'You are in: Opening Night',
    '2 tickets are yours: Opening Night',
  ]);
  expect(words(letGoSays('Opening Night', 1, true))).toBe(
    'You let 1 ticket go. It is back on sale.',
  );
  expect(words(letGoSays('Opening Night', 2, true))).toBe(
    'You let 2 tickets go. They are back on sale.',
  );
  expect(words(letGoSays('Opening Night', 2, false))).toBe('You let 2 tickets go.');
});
