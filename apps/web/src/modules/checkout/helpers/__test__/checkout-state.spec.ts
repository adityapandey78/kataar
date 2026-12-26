import { describe, expect, it } from 'vitest';
import type { RefundReason, RefundStatus, VisibleCheckoutStatus } from '@kataar/shared';
import {
  canStillChange,
  getCheckoutState,
  isSettling,
} from '@/modules/checkout/helpers/checkout-state';
import { refundText } from '@/modules/checkout/helpers/refund-text';
import type { Checkout, Hold } from '@/modules/checkout/types/checkout';

const hold = (status: Hold['status']) => ({ status }) as Hold;
const checkout = (status: VisibleCheckoutStatus) =>
  ({ status, refunds: [] as Checkout['refunds'] }) as Checkout;
const givenBack = (reason: RefundReason, status: RefundStatus = 'pending') =>
  ({
    ...checkout(status === 'succeeded' ? 'refunded' : 'refunding'),
    refunds: [{ id: 'refund', reason, status, amountMinor: 250_000 }],
  }) as Checkout;

describe('getCheckoutState', () => {
  it('can be paid while the hold is active, again after a failed or abandoned try', () => {
    expect(getCheckoutState(hold('active'), null, 'closed', false)).toBe('ready');
    expect(getCheckoutState(hold('active'), checkout('failed'), 'closed', false)).toBe('ready');
    expect(getCheckoutState(hold('active'), checkout('awaiting_payment'), 'open', false)).toBe(
      'paying',
    );
  });

  it('waits for the confirmation once Razorpay says it was paid, and is not open to be paid again', () => {
    expect(getCheckoutState(hold('active'), checkout('awaiting_payment'), 'paid', false)).toBe(
      'confirming',
    );
    expect(getCheckoutState(hold('active'), checkout('completed'), 'paid', false)).toBe(
      'confirmed',
    );
    expect(getCheckoutState(hold('expired'), checkout('expired'), 'paid', false)).toBe('expired');
  });

  it('is confirmed only when the server says so', () => {
    expect(getCheckoutState(hold('confirmed'), null, 'open', false)).toBe('confirmed');
    expect(getCheckoutState(hold('active'), checkout('completed'), 'open', false)).toBe(
      'confirmed',
    );
  });

  it('expires even with the payment window open, and turns to refunding when the money arrives late', () => {
    expect(getCheckoutState(hold('expired'), checkout('expired'), 'open', false)).toBe('expired');
    expect(getCheckoutState(hold('expired'), givenBack('late_payment'), 'open', false)).toBe(
      'refunding',
    );
  });

  it('no longer says that the tickets are theirs once the organizer has refunded the order, or they gave it back', () => {
    expect(getCheckoutState(hold('confirmed'), givenBack('buyer_request'), 'closed', false)).toBe(
      'cancelled',
    );
    expect(
      getCheckoutState(hold('confirmed'), givenBack('organizer_request'), 'closed', false),
    ).toBe('cancelled');
    expect(
      getCheckoutState(
        hold('confirmed'),
        givenBack('organizer_request', 'succeeded'),
        'closed',
        false,
      ),
    ).toBe('cancelled');
  });

  it('is over with the event, also for free tickets, and waits for the answer to a payment that is on its way', () => {
    expect(getCheckoutState(hold('confirmed'), null, 'closed', true)).toBe('cancelled');
    expect(getCheckoutState(hold('confirmed'), checkout('completed'), 'closed', true)).toBe(
      'cancelled',
    );
    expect(getCheckoutState(hold('active'), null, 'closed', true)).toBe('cancelled');
    expect(getCheckoutState(hold('active'), checkout('awaiting_payment'), 'paid', true)).toBe(
      'confirming',
    );
    expect(getCheckoutState(hold('active'), givenBack('late_payment'), 'paid', true)).toBe(
      'refunding',
    );
  });

  it('keeps the tickets when only a second payment went back', () => {
    const paidTwice = { ...givenBack('duplicate_payment'), status: 'completed' } as Checkout;
    expect(getCheckoutState(hold('confirmed'), paidTwice, 'closed', false)).toBe('confirmed');
  });
});

describe('how often the server is asked', () => {
  it.each([
    ['ready', true],
    ['paying', true],
    ['confirming', true],
    ['expired', true], // a payment made just in time may arrive now, and then the page tells of the refund
    ['confirmed', false],
    ['refunding', false],
    ['cancelled', false],
  ] as const)('goes on while "%s" can still change: %s', (state, expected) => {
    expect(canStillChange(state)).toBe(expected);
  });

  it('is every two seconds while a payment is on its way, and once the time has run out', () => {
    expect(isSettling('paying', 300)).toBe(true);
    expect(isSettling('confirming', 300)).toBe(true);
    expect(isSettling('ready', 0)).toBe(true);
    expect(isSettling('ready', 1)).toBe(false);
    expect(isSettling('expired', 0)).toBe(false);
  });
});

describe('refundText', () => {
  it('blames nobody for being late when the event is off', () => {
    expect(refundText('pending', 'Rang Bhavan', true).body).toBe(
      'The organizer has cancelled this event, so there are no tickets. All of it goes back to you. Banks usually take 5 to 7 working days.',
    );
    expect(refundText('pending', 'Rang Bhavan', false).body).toContain('after your time ran out');
  });

  it('says where the money is, and only promises what has happened', () => {
    expect(refundText('pending', 'Rang Bhavan', false).title).toBe('Refund on its way');
    expect(refundText('succeeded', 'Rang Bhavan', false).title).toBe('Refund sent');
    expect(refundText('failed', 'Rang Bhavan', false).body).toContain(
      'You are still owed all of the money. Please ask Rang Bhavan',
    );
  });
});
