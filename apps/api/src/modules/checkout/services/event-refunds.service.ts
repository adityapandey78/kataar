import { randomUUID } from 'node:crypto';
import { DBOS } from '@dbos-inc/dbos-sdk';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, asc, count, eq, gt, isNull } from 'drizzle-orm';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import type { AuditActor } from '@/common/audit/audit.types.js';
import { paidFor } from '@/common/db/booking-payment.js';
import type { Tx } from '@/common/db/db.js';
import { bookings, checkouts, events, holds, refunds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import type { Principal } from '@/common/types/principal.js';
import { QUICK_RETRIES, RETRY_ROUND_MS, untilDone } from '@/common/workflows/until-done.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { type RefundOrder, RefundsService } from '@/modules/checkout/services/refunds.service.js';
import { BookingsService } from '@/modules/inventory/services/bookings.service.js';

/**
 * How many orders are given back in a second, and so how many refunds a provider is asked for. 1,000 orders take about two minutes.
 * ponytail: one speed for everybody, and each event has its own. When several large events are cancelled at once and a provider says
 * "too many", put the refunds into one queue of the workflow engine with a limit for all of them.
 */
const A_SECOND = 10;

interface CancelledEvent {
  orgId: string;
  eventId: string;
  /** Who cancelled it, or tries its refunds again. */
  actor: AuditActor;
}

interface Order {
  bookingId: string;
  /** Null: free, or paid for at the box office. */
  checkoutId: string | null;
}

/**
 * Gives every order of a cancelled event back, as a durable workflow: one step for each order, so that it carries on where it was after a
 * crash, and one order that cannot be written holds up no other. The money goes the way of a single refund (`RefundsService`).
 */
@Injectable()
export class EventRefundsService {
  private readonly logger = new Logger(EventRefundsService.name);
  private readonly workflow: (event: CancelledEvent, isOnePass: boolean) => Promise<void>;
  private readonly retries: (event: CancelledEvent) => Promise<void>;

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly refunds: RefundsService,
    private readonly bookings: BookingsService,
    private readonly audit: AuditService,
  ) {
    this.workflow = DBOS.registerWorkflow((event: CancelledEvent, isOnePass: boolean) => this.refundAll(event, isOnePass), { name: 'refund_event' });
    this.retries = DBOS.registerWorkflow((event: CancelledEvent) => this.retryAll(event), { name: 'retry_refused' });
  }

  /**
   * Does nothing when it has already started. `again` names another run, for what the first could not see. It makes one pass and ends: the
   * first goes on for as long as an order is left, and one more like it each day would never end either.
   */
  async start(event: CancelledEvent, again?: string): Promise<void> {
    const workflowID = ['refund_event', event.eventId, again].filter(Boolean).join(':');
    await DBOS.startWorkflow(this.workflow, { workflowID })(event, again !== undefined);
  }

  /** Sends every refund of this event that the provider refused once more, in the background, and answers how many. Of two that ask at once, each is sent by one. */
  async retryRefused(principal: Principal, eventId: string): Promise<number> {
    assertCan(principal, 'order.refund');
    const { orgId } = principal;
    const refused = await this.tenantDb.withTenant(orgId, async (tx) => {
      const [event] = await tx.select({ id: events.id }).from(events).where(eq(events.id, eventId));
      if (!event) throw new NotFoundException('Event not found');
      const [found] = await tx.select({ refused: count() }).from(refusedOf(tx, eventId).as('refused'));
      return found!.refused;
    });
    if (refused > 0) await DBOS.startWorkflow(this.retries, { workflowID: `retry_refused:${eventId}:${randomUUID()}` })({ orgId, eventId, actor: auditActorFor(principal) });
    return refused;
  }

  /** Cancelled since then, in whichever organization. */
  async cancelledSince(since: Date): Promise<CancelledEvent[]> {
    const found = await this.tenantDb.asPublic((tx) => tx.select({ orgId: events.orgId, eventId: events.id }).from(events).where(gt(events.cancelledAt, since)));
    return found.map((event) => ({ ...event, actor: { type: 'system' } }));
  }

  private async refundAll(event: CancelledEvent, isOnePass: boolean): Promise<void> {
    await untilDone('last_bookings', () => this.lastBookings(event));
    let after: string | null = null;
    let hasFailed = false;
    for (;;) {
      const orders: Order[] = await untilDone('next_orders', () => this.standing(event, after));
      for (const order of orders) {
        try {
          const refund = await DBOS.runStep(() => this.takeBack(event, order), { name: 'take_back', ...QUICK_RETRIES });
          if (refund) await this.refunds.start(refund);
        } catch (error) {
          hasFailed = true;
          this.logger.error(`Booking ${order.bookingId} of cancelled event ${event.eventId} is tried again later: ${describeError(error)}`);
        }
      }
      after = orders.at(-1)?.bookingId ?? null;
      if (after === null && (isOnePass || !hasFailed)) return;
      if (after === null) hasFailed = false;
      // After the last one it begins again with those that are left
      await DBOS.sleep(after === null ? RETRY_ROUND_MS : 1_000);
    }
  }

  /**
   * Waits for the bookings that had begun when the event was cancelled. Each holds the key of its event until it is written, and one that
   * comes after this lock sees that the event is off. Here and not in the request: during a rush one follows the other, and this can take its turn late.
   */
  private async lastBookings({ orgId, eventId }: CancelledEvent): Promise<void> {
    await this.tenantDb.withTenant(orgId, (tx) => tx.select({ id: events.id }).from(events).where(eq(events.id, eventId)).for('update'));
  }

  /** Each at most once, and one that is refused again waits for the next person who asks. */
  private async retryAll({ orgId, eventId, actor }: CancelledEvent): Promise<void> {
    let after: string | null = null;
    for (;;) {
      const refused: { id: string }[] = await untilDone('next_refused', () => this.tenantDb.withTenant(orgId, (tx) => refusedOf(tx, eventId, after).orderBy(asc(refunds.id)).limit(A_SECOND)));
      for (const { id } of refused) {
        try {
          const { order, isPending } = await DBOS.runStep(() => this.refunds.tryAgain(orgId, id, actor), { name: 'try_again', ...QUICK_RETRIES });
          if (isPending) await this.refunds.start(order);
        } catch (error) {
          this.logger.error(`Refund ${id} of event ${eventId} was not tried again: ${describeError(error)}`);
        }
      }
      after = refused.at(-1)?.id ?? null;
      if (after === null) return;
      await DBOS.sleep(1_000);
    }
  }

  private standing({ orgId, eventId }: CancelledEvent, after: string | null): Promise<Order[]> {
    return this.tenantDb.withTenant(orgId, (tx) =>
      tx
        .select({ bookingId: bookings.id, checkoutId: checkouts.id })
        .from(bookings)
        .leftJoin(checkouts, paidFor)
        .where(and(eq(bookings.eventId, eventId), isNull(bookings.cancelledAt), after === null ? undefined : gt(bookings.id, after)))
        .orderBy(asc(bookings.id))
        .limit(A_SECOND),
    );
  }

  /** Takes the tickets of one order back, once. Answers the refund that has to be sent, if there is one. */
  private takeBack({ orgId, actor }: CancelledEvent, { bookingId, checkoutId }: Order): Promise<RefundOrder | null> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      if (checkoutId !== null) return this.refunds.giveBack(tx, orgId, checkoutId, { actor, action: 'booking.cancelled' });
      if (await this.bookings.cancelBooking(tx, bookingId)) await this.audit.record(tx, orgId, { actor, action: 'booking.cancelled', target: { type: 'booking', id: bookingId } });
      return null;
    });
  }
}

const refusedOf = (tx: Tx, eventId: string, after: string | null = null) =>
  tx
    .select({ id: refunds.id })
    .from(refunds)
    .innerJoin(checkouts, eq(checkouts.id, refunds.checkoutId))
    .innerJoin(holds, eq(holds.id, checkouts.holdId))
    .where(and(eq(holds.eventId, eventId), eq(refunds.status, 'failed'), after === null ? undefined : gt(refunds.id, after)))
    .$dynamic();
