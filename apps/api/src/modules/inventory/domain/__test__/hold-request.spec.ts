import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  normalizeHoldRequest,
  quantitiesBySection,
} from '@/modules/inventory/domain/hold-request.js';
import type { HoldRequestInput, NormalizedHoldRequest } from '@/modules/inventory/types/domain.js';
import { errorCode, type Outcome, outcomeOf } from '@test/unit/domain-error.js';

const limits = { maxTicketsPerHold: 10 };

describe('normalizeHoldRequest', () => {
  it('sorts seats and sections so concurrent holds always lock rows in the same order', () => {
    const generalAdmission = [
      { sectionId: 'lawn', quantity: 1 },
      { sectionId: 'floor', quantity: 2 },
    ];
    expect(normalizeHoldRequest({ seatIds: ['c', 'a', 'b'], generalAdmission }, limits)).toEqual({
      seatIds: ['a', 'b', 'c'],
      generalAdmission: [
        { sectionId: 'floor', quantity: 2 },
        { sectionId: 'lawn', quantity: 1 },
      ],
      totalTickets: 6,
    });
  });

  it('accepts general admission alone and counts its tickets', () => {
    expect(
      normalizeHoldRequest({ generalAdmission: [{ sectionId: 'floor', quantity: 4 }] }, limits),
    ).toEqual({
      seatIds: [],
      generalAdmission: [{ sectionId: 'floor', quantity: 4 }],
      totalTickets: 4,
    });
  });

  it('accepts reserved seats and general admission together, up to the limit', () => {
    const request = normalizeHoldRequest(
      { seatIds: ['s1', 's2'], generalAdmission: [{ sectionId: 'floor', quantity: 8 }] },
      limits,
    );
    expect(request.totalTickets).toBe(10);
  });

  it.each([
    ['an empty request', {}, 'hold.empty'],
    ['empty lists', { seatIds: [], generalAdmission: [] }, 'hold.empty'],
    ['the same seat twice', { seatIds: ['s1', 's1'] }, 'hold.duplicate_seat'],
    [
      'the same section twice',
      {
        generalAdmission: [
          { sectionId: 'f', quantity: 1 },
          { sectionId: 'f', quantity: 1 },
        ],
      },
      'hold.duplicate_section',
    ],
    [
      'a zero quantity',
      { generalAdmission: [{ sectionId: 'f', quantity: 0 }] },
      'hold.invalid_quantity',
    ],
    [
      'a fractional quantity',
      { generalAdmission: [{ sectionId: 'f', quantity: 1.5 }] },
      'hold.invalid_quantity',
    ],
    [
      'more tickets than allowed',
      { seatIds: ['a', 'b'], generalAdmission: [{ sectionId: 'f', quantity: 9 }] },
      'hold.too_many_tickets',
    ],
  ])('rejects %s', (_case, input, code) => {
    expect(errorCode(() => normalizeHoldRequest(input, limits))).toBe(code);
  });

  it('accepts exactly the requests within the limit and counts every ticket', () => {
    const input = fc.record({
      seatIds: fc.uniqueArray(fc.uuid(), { maxLength: 15 }),
      generalAdmission: fc.uniqueArray(
        fc.record({ sectionId: fc.uuid(), quantity: fc.integer({ min: 1, max: 12 }) }),
        { selector: (g) => g.sectionId, maxLength: 3 },
      ),
    });
    fc.assert(
      fc.property(input, fc.integer({ min: 1, max: 20 }), (request, maxTicketsPerHold) => {
        expect(outcomeOf(() => normalizeHoldRequest(request, { maxTicketsPerHold }))).toEqual(
          expectedOutcome(request, maxTicketsPerHold),
        );
      }),
    );
  });
});

/** An independent statement of the rule, written as plainly as possible. */
const expectedOutcome = (
  request: Required<HoldRequestInput>,
  maxTicketsPerHold: number,
): Outcome<NormalizedHoldRequest> => {
  const totalTickets =
    request.seatIds.length + request.generalAdmission.reduce((sum, line) => sum + line.quantity, 0);
  if (totalTickets === 0) {
    return { error: 'hold.empty' };
  }
  if (totalTickets > maxTicketsPerHold) {
    return { error: 'hold.too_many_tickets' };
  }
  const generalAdmission = request.generalAdmission.toSorted((a, b) =>
    a.sectionId < b.sectionId ? -1 : 1,
  );
  return { ok: { seatIds: request.seatIds.toSorted(), generalAdmission, totalTickets } };
};

describe('quantitiesBySection', () => {
  it('adds up the buckets of each section, in section order', () => {
    const items = [
      { sectionId: 'lawn', quantity: 1 },
      { sectionId: 'floor', quantity: 2 },
      { sectionId: 'lawn', quantity: 3 },
    ];
    expect(quantitiesBySection(items)).toEqual([
      { sectionId: 'floor', quantity: 2 },
      { sectionId: 'lawn', quantity: 4 },
    ]);
  });
});
