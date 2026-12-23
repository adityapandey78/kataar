import { describe, expect, it } from 'vitest';
import type { RefundReason, RefundStatus, VisibleCheckoutStatus } from '@kataar/shared';
import type { Checkout, Hold } from '@/modules/checkout/types';
import { checkoutState } from '@/modules/checkout/helpers/checkout-state';
import { refundWords } from '@/modules/checkout/helpers/refund-words';

const hold = (status: Hold['status']) => ({ status }) as Hold;
const checkout = (status: VisibleCheckoutStatus) => ({ status, refunds: [] as Checkout['refunds'] }) as Checkout;
const givenBack = (reason: RefundReason, status: RefundStatus = 'pending') =>
  ({ ...checkout(status === 'succeeded' ? 'refunded' : 'refunding'), refunds: [{ id: 'refund', reason, status, amountMinor: 250_000 }] }) as Checkout;

describe('checkoutState', () => {
  it('can be paid while the hold is active, again after a failed or abandoned try', () => {
    expect(checkoutState(hold('active'), null, 'closed')).toBe('ready');
    expect(checkoutState(hold('active'), checkout('failed'), 'closed')).toBe('ready');
    expect(checkoutState(hold('active'), checkout('awaiting_payment'), 'open')).toBe('paying');
  });

  it('waits for the confirmation once Razorpay says it was paid, and is not open to be paid again', () => {
    expect(checkoutState(hold('active'), checkout('awaiting_payment'), 'paid')).toBe('confirming');
    expect(checkoutState(hold('active'), checkout('completed'), 'paid')).toBe('confirmed');
    expect(checkoutState(hold('expired'), checkout('expired'), 'paid')).toBe('expired');
  });

  it('is confirmed only when the server says so', () => {
    expect(checkoutState(hold('confirmed'), null, 'open')).toBe('confirmed');
    expect(checkoutState(hold('active'), checkout('completed'), 'open')).toBe('confirmed');
  });

  it('expires even with the payment window open, and turns to refunding when the money arrives late', () => {
    expect(checkoutState(hold('expired'), checkout('expired'), 'open')).toBe('expired');
    expect(checkoutState(hold('expired'), givenBack('late_payment'), 'open')).toBe('refunding');
  });

  it('no longer says that the tickets are theirs once the organizer has refunded the order', () => {
    expect(checkoutState(hold('confirmed'), givenBack('organizer_request'), 'closed')).toBe('cancelled');
    expect(checkoutState(hold('confirmed'), givenBack('organizer_request', 'succeeded'), 'closed')).toBe('cancelled');
  });

  it('keeps the tickets when only a second payment went back', () => {
    const paidTwice = { ...givenBack('duplicate_payment'), status: 'completed' } as Checkout;
    expect(checkoutState(hold('confirmed'), paidTwice, 'closed')).toBe('confirmed');
  });
});

describe('refundWords', () => {
  it('says where the money is, and only promises what has happened', () => {
    expect(refundWords('pending', 'Rang Bhavan').title).toBe('Refund on its way');
    expect(refundWords('succeeded', 'Rang Bhavan').title).toBe('Refund sent');
    expect(refundWords('failed', 'Rang Bhavan').body).toContain('You are still owed all of the money. Please ask Rang Bhavan');
  });
});
