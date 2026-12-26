import { describe, expect, it } from 'vitest';
import type { MyTicket } from '@/common/types/services';
import {
  countTickets,
  findNewTicket,
  lateRefundStatus,
  listTickets,
} from '@/modules/checkout/helpers/order';
import type { Order } from '@/modules/checkout/types/checkout';

const order = (checkout: object | null = null) =>
  ({
    hold: {
      seats: [{ section: 'Stalls', row: 'A', number: 4 }],
      generalAdmission: [{ sectionId: 'floor', quantity: 2 }],
    },
    event: { id: 'event', sections: [{ id: 'floor', name: 'Floor' }] },
    checkout,
  }) as unknown as Order;

const ticket = (id: string, bookingId: string, status = 'valid', eventId = 'event') =>
  ({ id, bookingId, status, event: { id: eventId } }) as unknown as MyTicket;

it('counts and lists seats and standing places alike', () => {
  expect(countTickets(order().hold)).toBe(3);
  expect(listTickets(order())).toEqual([
    { section: 'Stalls', seat: { row: 'A', number: 4 } },
    { section: 'Floor', seat: null },
    { section: 'Floor', seat: null },
  ]);
});

describe('findNewTicket', () => {
  const tickets = [ticket('void', 'new', 'void'), ticket('old', 'old'), ticket('new', 'new')];

  it('finds a valid ticket of the new booking', () => {
    expect(findNewTicket(tickets, order({ bookingId: 'new' }))?.id).toBe('new');
  });

  it('takes any valid ticket for the event until the booking is known', () => {
    const ofAnotherEvent = ticket('elsewhere', 'other', 'valid', 'another');
    expect(findNewTicket([ofAnotherEvent, ...tickets], order())?.id).toBe('old');
    expect(findNewTicket(undefined, order())).toBeUndefined();
  });
});

it('says how the refund of a late payment stands, and not that of a second payment', () => {
  const refunds = [
    { reason: 'duplicate_payment', status: 'succeeded' },
    { reason: 'late_payment', status: 'failed' },
  ];
  expect(lateRefundStatus(order({ refunds }))).toBe('failed');
  expect(lateRefundStatus(order({ refunds: refunds.slice(0, 1) }))).toBe('pending');
});
