import { describe, expect, it } from 'vitest';
import { CHECKOUT_STATUSES, type CheckoutStatus } from '@kataar/shared';
import {
  actionForPaymentEvent,
  visibleStatus,
} from '@/modules/checkout/domain/checkout-lifecycle.js';

const captured = (providerPaymentId: string) => ({
  kind: 'payment_captured' as const,
  providerPaymentId,
});

describe('actionForPaymentEvent', () => {
  const failed = { kind: 'payment_failed' as const, providerPaymentId: 'pay_1' };

  it.each<CheckoutStatus>(['opening', 'awaiting_payment'])(
    'settles a capture for a checkout that is %s',
    (status) => {
      expect(actionForPaymentEvent({ status, providerPaymentId: null }, captured('pay_1'))).toEqual(
        { action: 'settle' },
      );
    },
  );

  it.each<CheckoutStatus>(['opening', 'awaiting_payment'])(
    'records a failed attempt on a checkout that is %s',
    (status) => {
      expect(actionForPaymentEvent({ status, providerPaymentId: null }, failed)).toEqual({
        action: 'record_failure',
      });
    },
  );

  it.each<CheckoutStatus>(['completed', 'refunding', 'refunded', 'failed'])(
    'ignores a failed attempt once the checkout is %s',
    (status) => {
      expect(actionForPaymentEvent({ status, providerPaymentId: 'pay_1' }, failed)).toEqual({
        action: 'ignore',
      });
    },
  );

  it('ignores another delivery of the payment a checkout completed with', () => {
    expect(
      actionForPaymentEvent({ status: 'completed', providerPaymentId: 'pay_1' }, captured('pay_1')),
    ).toEqual({ action: 'ignore' });
  });

  it('refunds a second payment for a completed checkout', () => {
    expect(
      actionForPaymentEvent({ status: 'completed', providerPaymentId: 'pay_1' }, captured('pay_2')),
    ).toEqual({
      action: 'refund',
      reason: 'duplicate_payment',
    });
  });

  it('refunds money for a checkout that can no longer sell', () => {
    expect(
      actionForPaymentEvent({ status: 'failed', providerPaymentId: null }, captured('pay_1')),
    ).toEqual({
      action: 'refund',
      reason: 'late_payment',
    });
  });

  it.each<CheckoutStatus>(['refunding', 'refunded'])(
    'routes another delivery of the payment a %s checkout returns to the same refund (which starts once)',
    (status) => {
      expect(
        actionForPaymentEvent({ status, providerPaymentId: 'pay_1' }, captured('pay_1')),
      ).toEqual({
        action: 'refund',
        reason: 'late_payment',
      });
      expect(
        actionForPaymentEvent({ status, providerPaymentId: 'pay_1' }, captured('pay_2')),
      ).toEqual({
        action: 'refund',
        reason: 'duplicate_payment',
      });
    },
  );

  it('never keeps money without a booking: every capture either settles, refunds, or is the completed payment again', () => {
    for (const status of CHECKOUT_STATUSES) {
      for (const providerPaymentId of [null, 'pay_1']) {
        const { action } = actionForPaymentEvent({ status, providerPaymentId }, captured('pay_1'));
        const alreadySettled = status === 'completed' && providerPaymentId === 'pay_1';
        expect(alreadySettled ? ['ignore'] : ['settle', 'refund']).toContain(action);
      }
    }
  });
});

describe('visibleStatus', () => {
  const expiresAt = new Date('2027-01-10T10:08:00Z');

  it('shows a checkout still waiting past its hold expiry as expired', () => {
    expect(visibleStatus('awaiting_payment', expiresAt, new Date('2027-01-10T10:08:00Z'))).toBe(
      'expired',
    );
    expect(visibleStatus('awaiting_payment', expiresAt, new Date('2027-01-10T10:07:59Z'))).toBe(
      'awaiting_payment',
    );
  });

  it('shows every other status as stored', () => {
    expect(visibleStatus('completed', expiresAt, new Date('2027-01-11T00:00:00Z'))).toBe(
      'completed',
    );
  });
});
