import { describe, expect, it } from 'vitest';
import { HOLD_STATUSES, type HoldStatus } from '@kataar/shared';
import { errorCode, outcomeOf } from '@test/unit/domain-error.js';
import { assertAdmitted, assertConfirmable, assertEventOnSale, assertNoOpenPayment, assertNotStarted, assertSalesOpen, isSeatFree, releaseAction } from '@/modules/inventory/domain/hold-lifecycle.js';

const now = new Date('2027-01-10T10:00:00.000Z');
const secondsFromNow = (seconds: number) => new Date(now.getTime() + seconds * 1000);

describe('isSeatFree', () => {
  it('treats an available seat as free', () => {
    expect(isSeatFree({ status: 'available', holdExpiresAt: null }, now)).toBe(true);
  });

  it('treats a seat held by a live hold as taken', () => {
    expect(isSeatFree({ status: 'held', holdExpiresAt: secondsFromNow(1) }, now)).toBe(false);
  });

  it('treats a seat whose hold expired as free, from the expiry instant on', () => {
    expect(isSeatFree({ status: 'held', holdExpiresAt: now }, now)).toBe(true);
    expect(isSeatFree({ status: 'held', holdExpiresAt: secondsFromNow(-60) }, now)).toBe(true);
  });

  it('never frees a sold seat', () => {
    expect(isSeatFree({ status: 'sold', holdExpiresAt: null }, now)).toBe(false);
  });
});

describe('assertEventOnSale', () => {
  it('allows holds while the event is on sale', () => {
    expect(() => assertEventOnSale('on_sale')).not.toThrow();
  });

  it.each(['draft', 'closed'] as const)('refuses holds while the event is %s', (status) => {
    expect(errorCode(() => assertEventOnSale(status))).toBe('hold.event_not_on_sale');
  });
});

describe('assertNotStarted', () => {
  it('sells online until the moment the event starts', () => {
    expect(() => assertNotStarted(secondsFromNow(1), now)).not.toThrow();
    expect(errorCode(() => assertNotStarted(now, now))).toBe('hold.event_started');
  });
});

describe('assertSalesOpen', () => {
  it('sells from the moment sales open, or at once without one', () => {
    expect(errorCode(() => assertSalesOpen(secondsFromNow(1), now))).toBe('hold.sales_not_open');
    expect(() => assertSalesOpen(now, now)).not.toThrow();
    expect(() => assertSalesOpen(null, now)).not.toThrow();
  });
});

describe('assertAdmitted', () => {
  it('asks buyers of an event with a waiting room, and only those, to be let in first', () => {
    expect(errorCode(() => assertAdmitted({ waitingRoom: true, salesOpenAt: null }, null))).toBe('hold.not_admitted');
    expect(() => assertAdmitted({ waitingRoom: true, salesOpenAt: null }, now)).not.toThrow();
    expect(() => assertAdmitted({ waitingRoom: false, salesOpenAt: now }, null)).not.toThrow();
  });

  it('counts only turns that began once sales had opened', () => {
    expect(errorCode(() => assertAdmitted({ waitingRoom: true, salesOpenAt: now }, secondsFromNow(-1)))).toBe('hold.not_admitted');
    expect(() => assertAdmitted({ waitingRoom: true, salesOpenAt: now }, now)).not.toThrow();
  });
});

describe('assertConfirmable', () => {
  it('confirms an active hold before it expires', () => {
    expect(() => assertConfirmable({ status: 'active', expiresAt: secondsFromNow(1) }, now)).not.toThrow();
  });

  it('refuses an active hold at or after its expiry', () => {
    expect(errorCode(() => assertConfirmable({ status: 'active', expiresAt: now }, now))).toBe('hold.expired');
  });

  it.each(['confirmed', 'released', 'expired'] as const)('refuses a hold that is already %s', (status) => {
    expect(errorCode(() => assertConfirmable({ status, expiresAt: secondsFromNow(60) }, now))).toBe('hold.not_active');
  });
});

describe('releaseAction', () => {
  it('frees the inventory of an active hold', () => {
    expect(releaseAction('active')).toBe('free_inventory');
  });

  it.each(['released', 'expired'] as const)('does nothing for a hold that is already %s, so a retried release is safe', (status) => {
    expect(releaseAction(status)).toBe('nothing');
  });

  it('refuses to release a confirmed hold: its tickets are sold', () => {
    expect(errorCode(() => releaseAction('confirmed'))).toBe('hold.already_confirmed');
  });

  it('has a decision for every hold status', () => {
    const decisions = HOLD_STATUSES.map((status: HoldStatus) => outcomeOf(() => releaseAction(status)));
    expect(decisions).toEqual([
      { ok: 'free_inventory' },
      { error: 'hold.already_confirmed' },
      { ok: 'nothing' },
      { ok: 'nothing' },
    ]);
  });
});

describe('assertNoOpenPayment', () => {
  const later = secondsFromNow(60);
  const earlier = secondsFromNow(-1);

  it('lets anyone act on a hold with no checkout', () => {
    expect(errorCode(() => assertNoOpenPayment({ checkoutId: null, expiresAt: later }, now, null))).toBe('no-error');
  });

  it('lets the checkout that owns the payment act on its hold', () => {
    expect(errorCode(() => assertNoOpenPayment({ checkoutId: 'c1', expiresAt: later }, now, 'c1'))).toBe('no-error');
  });

  it.each([
    ['a direct confirm or release', null],
    ['another checkout', 'c2'],
  ])('refuses %s while the payment is open', (_case, actingCheckout) => {
    expect(errorCode(() => assertNoOpenPayment({ checkoutId: 'c1', expiresAt: later }, now, actingCheckout))).toBe(
      'hold.checkout_in_progress',
    );
  });

  it('stops protecting the hold once it has expired: its payment can no longer complete', () => {
    expect(errorCode(() => assertNoOpenPayment({ checkoutId: 'c1', expiresAt: earlier }, now, null))).toBe('no-error');
  });
});
