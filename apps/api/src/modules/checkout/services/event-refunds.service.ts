import { randomUUID } from 'node:crypto';
import { DBOS } from '@dbos-inc/dbos-sdk';
import { Injectable, Logger } from '@nestjs/common';
import { and, asc, count, eq, gt, isNull } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  AUDIT_ACTOR_TYPE,
  PERMISSION,
  REFUND_STATUS,
  SECOND_MS,
} from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { isCheckoutOfBooking } from '@/common/db/booking-payment.js';
import { oneRow } from '@/common/db/db.js';
import { assertEventExists } from '@/common/db/first-or-not-found.js';
import { bookings, checkouts, events, holds, refunds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { QUICK_RETRIES, RETRY_ROUND_MS, untilDone } from '@/common/workflows/until-done.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { RefundRequestsService } from '@/modules/checkout/services/refund-requests.service.js';
import { RefundsService } from '@/modules/checkout/services/refunds.service.js';
import type {
  CancelledEvent,
  OrderToCancel,
  RefundOrder,
} from '@/modules/checkout/types/services.js';

/**
 * How many orders are given back in a second, and so how many refunds a provider is asked for. 1,000 orders take about two minutes.
 * ponytail: one speed for everybody, and each event has its own. When several large events are cancelled at once and a provider says
 * "too many", put the refunds into one queue of the workflow engine with a limit for all of them.
 */
const ORDERS_PER_SECOND = 10;

/**
 * Gives every order of a cancelled event back, as a durable workflow: one step for each order, so that it carries on where it was after a
 * crash, and one order that cannot be written holds up no other. The money goes the way of a single refund (`RefundsService`).
 */
@Injectable()
export class EventRefundsService {
  private readonly logger = new Logger(EventRefundsService.name);
  private readonly refundWorkflow: (event: CancelledEvent, isOnePass: boolean) => Promise<void>;
  private readonly retryWorkflow: (event: CancelledEvent) => Promise<void>;

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly refundRequests: RefundRequestsService,
    private readonly refundsService: RefundsService,
  ) {
    this.refundWorkflow = DBOS.registerWorkflow(
      (event: CancelledEvent, isOnePass: boolean) => this.refundAll(event, isOnePass),
      { name: 'refund_event' },
    );
    this.retryWorkflow = DBOS.registerWorkflow((event: CancelledEvent) => this.retryAll(event), {
      name: 'retry_refused',
    });
  }

  /** Goes on for as long as an order is left. Does nothing when it has already started. */
  async start(event: CancelledEvent): Promise<void> {
    const workflowID = `refund_event:${event.eventId}`;
    await DBOS.startWorkflow(this.refundWorkflow, { workflowID })(event, false);
  }

  /** One pass over the orders, for what the first run could not see. It ends, because one more like the first each day never would. */
  async startOnePass(event: CancelledEvent, runName: string): Promise<void> {
    const workflowID = `refund_event:${event.eventId}:${runName}`;
    await DBOS.startWorkflow(this.refundWorkflow, { workflowID })(event, true);
  }

  /** Sends every refund of this event that the provider refused once more, in the background, and answers how many. Of two that ask at once, each is sent by one. */
  async retryRefused(principal: Principal, eventId: string): Promise<number> {
    assertCan(principal, PERMISSION.ORDER_REFUND);
    const { orgId } = principal;
    const refused = await this.tenantDb.withTenant(orgId, async (tx) => {
      await assertEventExists(tx, eventId);
      const { total } = oneRow(
        await tx.select({ total: count() }).from(selectRefusedRefunds(tx, eventId).as('refused')),
      );
      return total;
    });
    if (refused > 0) {
      await DBOS.startWorkflow(this.retryWorkflow, {
        workflowID: `retry_refused:${eventId}:${randomUUID()}`,
      })({ orgId, eventId, actor: auditActorFor(principal) });
    }
    return refused;
  }

  /** Cancelled since then, in whichever organization. */
  async loadCancelledSince(since: Date): Promise<CancelledEvent[]> {
    const cancelled = await this.tenantDb.asPublic((tx) =>
      tx
        .select({ orgId: events.orgId, eventId: events.id })
        .from(events)
        .where(gt(events.cancelledAt, since)),
    );
    return cancelled.map((event) => ({ ...event, actor: { type: AUDIT_ACTOR_TYPE.SYSTEM } }));
  }

  private async refundAll(event: CancelledEvent, isOnePass: boolean): Promise<void> {
    await untilDone('last_bookings', () => this.waitForLastBookings(event));
    for (;;) {
      const areAllDone = await this.refundEachOrder(event);
      if (areAllDone || isOnePass) {
        return;
      }
      // Then it begins again with those that are left
      await DBOS.sleep(RETRY_ROUND_MS);
    }
  }

  /**
   * Waits for the bookings that had begun when the event was cancelled. Each holds the key of its event until it is written, and one that
   * comes after this lock sees that the event is off. Here and not in the request: during a rush one follows the other, and this can take its turn late.
   */
  private async waitForLastBookings({ orgId, eventId }: CancelledEvent): Promise<void> {
    await this.tenantDb.withTenant(orgId, (tx) =>
      tx.select({ id: events.id }).from(events).where(eq(events.id, eventId)).for('update'),
    );
  }

  /** One pass over all orders. False when one of them could not be written. */
  private async refundEachOrder(event: CancelledEvent): Promise<boolean> {
    let areAllDone = true;
    let after: string | null = null;
    for (;;) {
      const orders: OrderToCancel[] = await untilDone('next_orders', () =>
        this.loadNextOrders(event, after),
      );
      for (const order of orders) {
        const isDone = await this.refundOrder(event, order);
        areAllDone &&= isDone;
      }
      after = orders.at(-1)?.bookingId ?? null;
      if (after === null) {
        return areAllDone;
      }
      await DBOS.sleep(SECOND_MS);
    }
  }

  private loadNextOrders(
    { orgId, eventId }: CancelledEvent,
    after: string | null,
  ): Promise<OrderToCancel[]> {
    return this.tenantDb.withTenant(orgId, (tx) =>
      tx
        .select({ bookingId: bookings.id, checkoutId: checkouts.id })
        .from(bookings)
        .leftJoin(checkouts, isCheckoutOfBooking)
        .where(
          and(
            eq(bookings.eventId, eventId),
            isNull(bookings.cancelledAt),
            after === null ? undefined : gt(bookings.id, after),
          ),
        )
        .orderBy(asc(bookings.id))
        .limit(ORDERS_PER_SECOND),
    );
  }

  private async refundOrder(event: CancelledEvent, order: OrderToCancel): Promise<boolean> {
    try {
      const refund = await DBOS.runStep(() => this.cancelOrder(event, order), {
        name: 'take_back',
        ...QUICK_RETRIES,
      });
      if (refund) {
        await this.refundsService.start(refund);
      }
      return true;
    } catch (error) {
      this.logger.error(
        `Booking ${order.bookingId} of cancelled event ${event.eventId} is tried again later: ${describeError(error)}`,
      );
      return false;
    }
  }

  private cancelOrder(
    { orgId, actor }: CancelledEvent,
    order: OrderToCancel,
  ): Promise<RefundOrder | null> {
    return this.tenantDb.withTenant(orgId, (tx) =>
      this.refundRequests.cancelOrder(tx, orgId, order, {
        actor,
        action: AUDIT_ACTION.BOOKING_CANCELLED,
      }),
    );
  }

  /** Each at most once, and one that is refused again waits for the next person who asks. */
  private async retryAll(event: CancelledEvent): Promise<void> {
    let after: string | null = null;
    for (;;) {
      const refused: { id: string }[] = await untilDone('next_refused', () =>
        this.loadNextRefused(event, after),
      );
      for (const { id } of refused) {
        await this.retryRefund(event, id);
      }
      after = refused.at(-1)?.id ?? null;
      if (after === null) {
        return;
      }
      await DBOS.sleep(SECOND_MS);
    }
  }

  private loadNextRefused(
    { orgId, eventId }: CancelledEvent,
    after: string | null,
  ): Promise<{ id: string }[]> {
    return this.tenantDb.withTenant(orgId, (tx) =>
      selectRefusedRefunds(tx, eventId, after).orderBy(asc(refunds.id)).limit(ORDERS_PER_SECOND),
    );
  }

  private async retryRefund(
    { orgId, eventId, actor }: CancelledEvent,
    refundId: string,
  ): Promise<void> {
    try {
      const { order, isPending } = await DBOS.runStep(
        () => this.refundRequests.prepareRetry(orgId, refundId, actor),
        { name: 'try_again', ...QUICK_RETRIES },
      );
      if (isPending) {
        await this.refundsService.start(order);
      }
    } catch (error) {
      this.logger.error(
        `Refund ${refundId} of event ${eventId} was not tried again: ${describeError(error)}`,
      );
    }
  }
}

const selectRefusedRefunds = (tx: Tx, eventId: string, after: string | null = null) =>
  tx
    .select({ id: refunds.id })
    .from(refunds)
    .innerJoin(checkouts, eq(checkouts.id, refunds.checkoutId))
    .innerJoin(holds, eq(holds.id, checkouts.holdId))
    .where(
      and(
        eq(holds.eventId, eventId),
        eq(refunds.status, REFUND_STATUS.FAILED),
        after === null ? undefined : gt(refunds.id, after),
      ),
    )
    .$dynamic();
