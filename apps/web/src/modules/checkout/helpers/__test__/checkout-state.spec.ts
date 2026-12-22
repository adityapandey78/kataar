import { describe, expect, it } from 'vitest';
import type { Checkout, CheckoutStatus, Hold } from '../../types';
import { checkoutState } from '../checkout-state';

const hold = (status: Hold['status']) => ({ status }) as Hold;
const checkout = (status: CheckoutStatus) => ({ status }) as Checkout;

describe('checkoutState', () => {
  it('can be paid while the hold is active, again after a failed or abandoned try', () => {
    expect(checkoutState(hold('active'), null, false)).toBe('ready');
    expect(checkoutState(hold('active'), checkout('failed'), false)).toBe('ready');
    expect(checkoutState(hold('active'), checkout('awaiting_payment'), true)).toBe('paying');
  });

  it('is confirmed only when the server says so', () => {
    expect(checkoutState(hold('confirmed'), null, true)).toBe('confirmed');
    expect(checkoutState(hold('active'), checkout('completed'), true)).toBe('confirmed');
  });

  it('expires even with the payment window open, and turns to refunding when the money arrives late', () => {
    expect(checkoutState(hold('expired'), checkout('expired'), true)).toBe('expired');
    expect(checkoutState(hold('expired'), checkout('refunding'), true)).toBe('refunding');
  });
});
