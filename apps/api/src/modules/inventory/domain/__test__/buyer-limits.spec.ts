import { describe, expect, it } from 'vitest';
import {
  assertBuyerMayHold,
  assertWithinPersonLimit,
} from '@/modules/inventory/domain/buyer-limits.js';
import type { BuyerRecord } from '@/modules/inventory/types/domain.js';
import { errorCode } from '@test/unit/domain-error.js';

const newcomer: BuyerRecord = { tickets: 0, boughtInTurn: false, unpaid: 0 };
const mayHold = (
  record: Partial<BuyerRecord>,
  quantity = 1,
  maxTicketsPerPerson: number | null = 4,
) =>
  errorCode(() =>
    assertBuyerMayHold({ maxTicketsPerPerson }, { ...newcomer, ...record }, quantity),
  );

describe('assertWithinPersonLimit', () => {
  it('allows as many as the limit, all orders together', () => {
    expect(() => assertWithinPersonLimit(4, 0, 4)).not.toThrow();
    expect(() => assertWithinPersonLimit(4, 3, 1)).not.toThrow();
  });

  it('allows any number where there is no limit', () => {
    expect(() => assertWithinPersonLimit(null, 500, 50)).not.toThrow();
  });

  it.each([
    [4, 4, 1, 0, 'You have 4 tickets for this event, the most for one person.'],
    [1, 1, 1, 0, 'You have 1 ticket for this event, the most for one person.'],
    [4, 3, 2, 1, 'You can take 1 more ticket for this event.'],
    [4, 2, 3, 2, 'You can take 2 more tickets for this event.'],
  ])(
    'of %i, says to someone with %i who wants %i that %i are left',
    (max, tickets, quantity, left, message) => {
      expect(() => assertWithinPersonLimit(max, tickets, quantity)).toThrow(
        expect.objectContaining({ code: 'hold.person_limit', message, details: { max, left } }),
      );
    },
  );
});

describe('assertBuyerMayHold', () => {
  it('lets a newcomer hold', () => {
    expect(mayHold({})).toBe('no-error');
  });

  it('refuses a second purchase in one turn', () => {
    expect(mayHold({ tickets: 1, boughtInTurn: true })).toBe('hold.admission_used');
    expect(mayHold({ tickets: 1, boughtInTurn: true }, 1, null)).toBe('hold.admission_used');
  });

  it('does not send someone back to the queue who could not buy there either', () => {
    expect(mayHold({ tickets: 4, boughtInTurn: true })).toBe('hold.person_limit');
  });

  it('stops whoever held ten times without buying, with or without a limit per person', () => {
    expect(mayHold({ unpaid: 9 })).toBe('no-error');
    expect(mayHold({ unpaid: 10 })).toBe('hold.too_many_unpaid');
    expect(mayHold({ unpaid: 10 }, 1, null)).toBe('hold.too_many_unpaid');
  });
});
