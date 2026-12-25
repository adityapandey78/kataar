import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toBuyerPrice } from '@kataar/shared';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { BookingsService } from '@/modules/inventory/services/bookings.service.js';
import { standingClub, type VenueResponse } from '@test/fixtures.js';
import {
  type Client,
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  signInWithCode,
  type TestApp,
} from '@test/support.js';

/**
 * Random sequences of holds, payments, holds let go, holds that run out, refunds and passing time, for a ticket type with two batches that have a number and a last
 * one that has none. The first of them ends, and the second opens at a set time, so there can be a pause between them. Some holds are at the door, others by a buyer
 * who has read a full price. A plain model says what each hold costs or why there is none, and the tables are counted after every step. The second test runs them side by side.
 */

const PLACES = 40;
const HOLD_SECONDS = 60;
/** The times in seconds after the event went on sale. */
const BATCHES = [
  { name: 'Early bird', priceMinor: 1_000, quantity: 5, opens: 0, ends: 150 },
  { name: 'Second release', priceMinor: 2_000, quantity: 8, opens: 70, ends: null },
  { name: 'Regular', priceMinor: 3_000, quantity: null, opens: 0, ends: null },
];

type Step =
  | { do: 'hold'; tickets: number; seen: number | null; atDoor: boolean }
  | { do: 'pay' | 'let go' | 'refund'; which: number }
  | { do: 'wait'; seconds: number };

const which = fc.nat(30);
const step: fc.Arbitrary<Step> = fc.oneof(
  {
    weight: 5,
    arbitrary: fc.record({
      do: fc.constant('hold' as const),
      tickets: fc.integer({ min: 1, max: 4 }),
      seen: fc.constantFrom(null, 1_000, 2_000, 3_000),
      atDoor: fc.boolean(),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      do: fc.constantFrom('pay' as const, 'let go' as const, 'refund' as const),
      which,
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      do: fc.constant('wait' as const),
      seconds: fc.constantFrom(20, HOLD_SECONDS),
    }),
  },
);

interface Sale {
  id: string;
  bookingId: string | null;
  tickets: number;
  batch: number;
  state: 'held' | 'paid' | 'free' | 'refunded';
  until: number;
}

/** What should happen, written as plainly as possible. A hold that has run out counts as free: the API takes it back when that makes a difference. */
class Model {
  readonly sales: Sale[] = [];

  /** `now`: seconds since the event went on sale. */
  constructor(private readonly now: () => number) {}

  /** A refunded ticket is a place again, and not a ticket at its old price. */
  private left(batch: number): number {
    return (BATCHES[batch]!.quantity ?? Infinity) - this.count((sale) => sale.batch === batch);
  }
  private count(which: (sale: Sale) => boolean): number {
    return this.sales
      .filter(
        (sale) =>
          sale.state !== 'free' &&
          !(sale.state === 'held' && sale.until <= this.now()) &&
          which(sale),
      )
      .reduce((sum, { tickets }) => sum + tickets, 0);
  }

  /** The batch that these tickets are from, or the code of the refusal, with the total when that is why. `most` is what they were seen to cost, or null. */
  hold(
    tickets: number,
    most: number | null,
    total: (batch: number) => number,
    atDoor: boolean,
  ): { batch: number } | { code: string; totalMinor?: number } {
    const inTime = [...BATCHES.keys()].filter(
      (batch) => (BATCHES[batch]!.ends ?? Infinity) > this.now(),
    );
    // First what they cost at best, then what they cost
    for (const least of [1, tickets]) {
      // One after the other: what comes after a batch that has tickets left and is not open yet cannot be open either
      const isAhead = (one: number) => !atDoor && BATCHES[one]!.opens > this.now();
      const batch = inTime.find(
        (one) => this.left(one) >= least || (isAhead(one) && this.left(one) > 0),
      )!;
      const isTooMany = inTime.some((one) => one < batch && this.left(one) > 0);
      if (isAhead(batch)) {
        return { code: isTooMany ? 'hold.too_few_in_batch' : 'hold.between_batches' };
      }
      if (most !== null && total(batch) > most) {
        return { code: 'hold.price_changed', totalMinor: total(batch) };
      }
      if (least === tickets) {
        return PLACES - this.count(({ state }) => state !== 'refunded') >= tickets
          ? { batch }
          : { code: 'hold.sold_out' };
      }
    }
    throw new Error('Not reached');
  }
}

describe('batches with a number, for any sequence', () => {
  let t: TestApp;
  let organizer: Organizer;
  let club: VenueResponse;
  /** Each of them holds tickets of an event once, so that nothing else stands in their way. When all have, the rest is sold at the door. */
  let buyers: Client[];

  beforeAll(async () => {
    t = await createTestApp();
    organizer = await createOrganizer(t, 'batch-model');
    club = (await organizer.api('POST', '/v1/venues', standingClub(PLACES))).json<VenueResponse>();
    buyers = await Promise.all(Array.from({ length: 12 }, () => signInWithCode(t)));
  });
  afterAll(() => t.app.close());

  const eventOnSale = async (from: number): Promise<string> => {
    const after = (seconds: number | null) =>
      seconds ? new Date(from + seconds * 1000).toISOString() : null;
    const startsAt = after(30 * 86_400);
    const batches = BATCHES.map(({ name, priceMinor, quantity, opens, ends }) => ({
      name,
      priceMinor,
      quantity,
      opensAt: after(opens),
      endsAt: after(ends),
    }));
    const ticketTypes = [
      {
        name: 'Floor',
        priceMinor: 3_000,
        currency: 'INR',
        sectionIds: [club.sections[0]!.id],
        batches,
      },
    ];
    const created = await organizer.api('POST', '/v1/events', {
      venueId: club.id,
      name: 'Any order',
      startsAt,
      holdTtlSeconds: HOLD_SECONDS,
      ticketTypes,
    });
    const { id } = created.json<{ id: string }>();
    assert.equal((await organizer.api('POST', `/v1/events/${id}/publish`)).statusCode, 200);
    return id;
  };

  const hold = async (
    eventId: string,
    tickets: number,
    expectedTotalMinor: number | null,
    buyer?: Client,
  ) => {
    const body = {
      generalAdmission: [{ sectionId: club.sections[0]!.id, quantity: tickets }],
      ...(expectedTotalMinor !== null && { expectedTotalMinor }),
    };
    const answer = await (buyer
      ? buyer.request('POST', `/v1/store/${organizer.slug}/events/${eventId}/holds`, { body })
      : organizer.api('POST', `/v1/events/${eventId}/holds`, body));
    return answer.json<{
      id: string;
      code?: string;
      totalMinor?: number;
      details?: { totalMinor?: number };
    }>();
  };
  const pay = async (holdId: string) =>
    (await organizer.api('POST', `/v1/holds/${holdId}/confirm`)).json<{
      id: string;
      code?: string;
    }>();
  const refund = (bookingId: string) =>
    t.app
      .get(TenantDb)
      .withTenant(organizer.orgId, (tx) => t.app.get(BookingsService).cancelBooking(tx, bookingId));

  /** In the tables: never more than the number, the counters agree with the holds, and "sold out" with the counters. */
  const assertCounted = async (eventId: string): Promise<void> => {
    const batches = await ownerQuery<{
      position: number;
      quantity: number;
      held: number;
      sold: number;
      inHolds: number;
      inBookings: number;
      full: boolean;
      ticketsAtPrice: number;
    }>(
      `select batch.position, batch.quantity, batch.full_at is not null as full,
         (select sum(held)::int from batch_buckets where batch_id = batch.id) as held,
         (select sum(sold)::int from batch_buckets where batch_id = batch.id) as sold,
         (select coalesce(sum(part.quantity), 0)::int from hold_batches part join holds on holds.id = part.hold_id where part.batch_id = batch.id and holds.status = 'active') as "inHolds",
         (select coalesce(sum(part.quantity), 0)::int from hold_batches part join holds on holds.id = part.hold_id where part.batch_id = batch.id and holds.status = 'confirmed') as "inBookings",
         (select count(*)::int from tickets where tickets.event_id = batch.event_id and tickets.price_minor = batch.price_minor) as "ticketsAtPrice"
       from ticket_batches batch where batch.event_id = $1 and batch.quantity is not null order by batch.position`,
      [eventId],
    );
    assert.equal(batches.length, 2);
    for (const { quantity, held, sold, inHolds, inBookings, full, ticketsAtPrice } of batches) {
      assert.deepEqual(
        { held, sold, full },
        { held: inHolds, sold: inBookings, full: inHolds + inBookings === quantity },
      );
      assert.equal(ticketsAtPrice, sold);
      assert.ok(held + sold <= quantity);
    }
  };

  it('costs what the model says, asks before it costs more, and never sells more at a price than there are', async () => {
    const run = fc.assert(
      fc.asyncProperty(fc.array(step, { maxLength: 40, size: 'max' }), async (steps) => {
        const from = t.clock.now().getTime();
        const eventId = await eventOnSale(from);
        let waited = 0;
        // Only waiting counts as time, and a second of the clock on the wall is nothing beside it
        const model = new Model(() => waited);
        const waiting = buyers.values();
        for (const next of steps) {
          switch (next.do) {
            case 'hold': {
              const buyer = next.atDoor ? undefined : waiting.next().value;
              const pays = (priceMinor: number) =>
                (buyer ? toBuyerPrice(priceMinor).priceMinor : priceMinor) * next.tickets;
              const most = next.seen === null ? null : pays(next.seen);
              const expected = model.hold(
                next.tickets,
                most,
                (batch) => pays(BATCHES[batch]!.priceMinor),
                !buyer,
              );
              const answer = await hold(eventId, next.tickets, most, buyer);
              if ('code' in expected) {
                assert.deepEqual(
                  [answer.code, answer.details?.totalMinor],
                  [expected.code, expected.totalMinor],
                );
              } else {
                assert.equal(
                  answer.totalMinor,
                  BATCHES[expected.batch]!.priceMinor * next.tickets,
                  answer.code,
                );
                model.sales.push({
                  id: answer.id,
                  bookingId: null,
                  tickets: next.tickets,
                  batch: expected.batch,
                  state: 'held',
                  until: waited + HOLD_SECONDS,
                });
              }
              break;
            }
            case 'pay': {
              const held = model.sales.filter(({ state }) => state === 'held');
              const sale = held[next.which % held.length];
              if (!sale) {
                break;
              }
              const { id, code } = await pay(sale.id);
              // The second is what it says once somebody else's hold took the tickets back
              if (sale.until <= waited) {
                assert.ok(code === 'hold.expired' || code === 'hold.not_active', code);
              } else {
                Object.assign(sale, { state: 'paid', bookingId: id });
              }
              break;
            }
            case 'let go': {
              const held = model.sales.filter(({ state }) => state === 'held');
              const sale = held[next.which % held.length];
              if (!sale) {
                break;
              }
              await organizer.api('DELETE', `/v1/holds/${sale.id}`);
              sale.state = 'free';
              break;
            }
            case 'refund': {
              const paid = model.sales.filter(({ state }) => state === 'paid');
              const sale = paid[next.which % paid.length];
              if (!sale?.bookingId) {
                break;
              }
              await refund(sale.bookingId);
              sale.state = 'refunded';
              break;
            }
            case 'wait':
              t.clock.advance(next.seconds);
              waited += next.seconds;
          }
          await assertCounted(eventId);
        }
        t.clock.advance(-waited);
      }),
      { numRuns: 25 },
    );
    await expect(run).resolves.toBeUndefined();
    // Ten seconds alone, and more than the usual minute while the whole suite and other work share the machine
  }, 180_000);

  it('counts right when all of it happens at the same time', async () => {
    const run = fc.assert(
      fc.asyncProperty(
        fc.array(fc.array(step, { minLength: 3, maxLength: 12, size: 'max' }), {
          minLength: 6,
          maxLength: 12,
          size: 'max',
        }),
        async (people) => {
          const eventId = await eventOnSale(t.clock.now().getTime());
          let waited = 0;
          const codes = new Set<string>();
          await Promise.all(
            people.map(async (steps, person) => {
              const buyer = buyers[person]!;
              let held: string | null = null;
              let booked: string | null = null;
              for (const next of steps) {
                switch (next.do) {
                  case 'hold': {
                    const answer = await hold(
                      eventId,
                      next.tickets,
                      next.seen === null ? null : toBuyerPrice(next.seen).priceMinor * next.tickets,
                      next.atDoor ? undefined : buyer,
                    );
                    if (answer.code) {
                      codes.add(answer.code);
                    } else {
                      held = answer.id;
                    }
                    break;
                  }
                  case 'pay': {
                    if (!held) {
                      break;
                    }
                    const answer = await pay(held);
                    if (answer.code) {
                      codes.add(answer.code);
                    } else {
                      booked = answer.id;
                    }
                    held = null;
                    break;
                  }
                  case 'let go':
                    if (held) {
                      await organizer.api('DELETE', `/v1/holds/${held}`);
                    }
                    held = null;
                    break;
                  case 'refund':
                    if (booked) {
                      await refund(booked);
                    }
                    booked = null;
                    break;
                  case 'wait':
                    t.clock.advance(next.seconds);
                    waited += next.seconds;
                }
              }
            }),
          );
          t.clock.advance(-waited);
          await assertCounted(eventId);
          // Nothing else is ever said: no 500 above all
          assert.deepEqual(
            [...codes].filter(
              (code) =>
                ![
                  'hold.price_changed',
                  'hold.between_batches',
                  'hold.too_few_in_batch',
                  'hold.already_active',
                  'hold.sold_out',
                  'hold.expired',
                  'hold.not_active',
                  'busy.retry',
                ].includes(code),
            ),
            [],
          );
        },
      ),
      { numRuns: 15 },
    );
    await expect(run).resolves.toBeUndefined();
  }, 180_000);
});
