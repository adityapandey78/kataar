import { describe, expect, it } from 'vitest';
import type { RefundReason, RefundStatus, VisibleCheckoutStatus } from '@kataar/shared';
import { checkoutState } from '@/modules/checkout/helpers/checkout-state';
import { refundWords } from '@/modules/checkout/helpers/refund-words';
import type { Checkout, Hold } from '@/modules/checkout/types/checkout';

const hold = (status: Hold['status']) => ({ status }) as Hold;
const checkout = (status: VisibleCheckoutStatus) =>
  ({ status, refunds: [] as Checkout['refunds'] }) as Checkout;
const givenBack = (reason: RefundReason, status: RefundStatus = 'pending') =>
  ({
    ...checkout(status === 'succeeded' ? 'refunded' : 'refunding'),
    refunds: [{ id: 'refund', reason, status, amountMinor: 250_000 }],
  }) as Checkout;

describe('checkoutState', () => {
  it('can be paid while the hold is active, again after a failed or abandoned try', () => {
    expect(checkoutState(hold('active'), null, 'closed', false)).toBe('ready');
    expect(checkoutState(hold('active'), checkout('failed'), 'closed', false)).toBe('ready');
    expect(checkoutState(hold('active'), checkout('awaiting_payment'), 'open', false)).toBe(
      'paying',
    );
  });

  it('waits for the confirmation once Razorpay says it was paid, and is not open to be paid again', () => {
    expect(checkoutState(hold('active'), checkout('awaiting_payment'), 'paid', false)).toBe(
      'confirming',
    );
    expect(checkoutState(hold('active'), checkout('completed'), 'paid', false)).toBe('confirmed');
    expect(checkoutState(hold('expired'), checkout('expired'), 'paid', false)).toBe('expired');
  });

  it('is confirmed only when the server says so', () => {
    expect(checkoutState(hold('confirmed'), null, 'open', false)).toBe('confirmed');
    expect(checkoutState(hold('active'), checkout('completed'), 'open', false)).toBe('confirmed');
  });

  it('expires even with the payment window open, and turns to refunding when the money arrives late', () => {
    expect(checkoutState(hold('expired'), checkout('expired'), 'open', false)).toBe('expired');
    expect(checkoutState(hold('expired'), givenBack('late_payment'), 'open', false)).toBe(
      'refunding',
    );
  });

  it('no longer says that the tickets are theirs once the organizer has refunded the order, or they gave it back', () => {
    expect(checkoutState(hold('confirmed'), givenBack('buyer_request'), 'closed', false)).toBe(
      'cancelled',
    );
    expect(checkoutState(hold('confirmed'), givenBack('organizer_request'), 'closed', false)).toBe(
      'cancelled',
    );
    expect(
      checkoutState(
        hold('confirmed'),
        givenBack('organizer_request', 'succeeded'),
        'closed',
        false,
      ),
    ).toBe('cancelled');
  });

  it('is over with the event, also for free tickets, and waits for the answer to a payment that is on its way', () => {
    expect(checkoutState(hold('confirmed'), null, 'closed', true)).toBe('cancelled');
    expect(checkoutState(hold('confirmed'), checkout('completed'), 'closed', true)).toBe(
      'cancelled',
    );
    expect(checkoutState(hold('active'), null, 'closed', true)).toBe('cancelled');
    expect(checkoutState(hold('active'), checkout('awaiting_payment'), 'paid', true)).toBe(
      'confirming',
    );
    expect(checkoutState(hold('active'), givenBack('late_payment'), 'paid', true)).toBe(
      'refunding',
    );
  });

  it('keeps the tickets when only a second payment went back', () => {
    const paidTwice = { ...givenBack('duplicate_payment'), status: 'completed' } as Checkout;
    expect(checkoutState(hold('confirmed'), paidTwice, 'closed', false)).toBe('confirmed');
  });
});

describe('refundWords', () => {
  it('blames nobody for being late when the event is off', () => {
    expect(refundWords('pending', 'Rang Bhavan', true).body).toBe(
      'The organizer has cancelled this event, so there are no tickets. All of it goes back to you. Banks usually take 5 to 7 working days.',
    );
    expect(refundWords('pending', 'Rang Bhavan', false).body).toContain('after your time ran out');
  });

  it('says where the money is, and only promises what has happened', () => {
    expect(refundWords('pending', 'Rang Bhavan', false).title).toBe('Refund on its way');
    expect(refundWords('succeeded', 'Rang Bhavan', false).title).toBe('Refund sent');
    expect(refundWords('failed', 'Rang Bhavan', false).body).toContain(
      'You are still owed all of the money. Please ask Rang Bhavan',
    );
  });
});
