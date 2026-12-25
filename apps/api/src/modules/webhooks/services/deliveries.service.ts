import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, lt, or } from 'drizzle-orm';
import {
  DELIVERY_STATE,
  MAX_SENT_BY_HAND,
  PERMISSION,
  WEBHOOK_ERROR,
  WEBHOOK_TEST,
  type WebhookDeliveries,
  type WebhookDelivery,
  type WebhookMessage,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { oneRow } from '@/common/db/db.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { webhookDeliveries, webhookEndpoints } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { toPage } from '@/common/db/to-page.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { queueDelivery } from '@/common/webhooks/queue-delivery.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import type { DeliveriesQueryDto } from '@/modules/webhooks/dto/webhook.dto.js';
import type { Delivery } from '@/modules/webhooks/types/services.js';

/** What was sent to an address, and sending something to it by hand. The worker does the sending. */
@Injectable()
export class DeliveriesService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
  ) {}

  list(
    principal: Principal,
    endpointId: string,
    { state, cursor, limit }: DeliveriesQueryDto,
  ): Promise<WebhookDeliveries> {
    assertCan(principal, PERMISSION.WEBHOOK_MANAGE);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      await findEndpoint(tx, endpointId);
      const rows = await tx
        .select()
        .from(webhookDeliveries)
        .where(
          and(
            eq(webhookDeliveries.endpointId, endpointId),
            state && eq(webhookDeliveries.state, state),
            cursor ? lt(webhookDeliveries.id, cursor) : undefined,
          ),
        )
        .orderBy(desc(webhookDeliveries.id))
        .limit(limit + 1);
      const { page, nextCursor } = toPage(rows, limit);
      return { data: page.map(toView), nextCursor };
    });
  }

  sendTest(principal: Principal, endpointId: string): Promise<WebhookDelivery> {
    const id = randomUUID();
    const createdAt = this.clock.now();
    const message: WebhookMessage = {
      id,
      type: WEBHOOK_TEST,
      createdAt,
      data: {
        bookingId: randomUUID(),
        orderId: randomUUID(),
        eventId: randomUUID(),
        ticketCount: 2,
        totalMinor: 250_000,
        currency: 'INR',
      },
    };
    return this.sendByHand(principal, endpointId, () =>
      Promise.resolve({ eventId: id, type: WEBHOOK_TEST, body: JSON.stringify(message) }),
    );
  }

  sendAgain(
    principal: Principal,
    endpointId: string,
    deliveryId: string,
  ): Promise<WebhookDelivery> {
    return this.sendByHand(principal, endpointId, async (tx) => {
      const earlier = firstOrNotFound(
        await tx
          .select()
          .from(webhookDeliveries)
          .where(
            and(eq(webhookDeliveries.id, deliveryId), eq(webhookDeliveries.endpointId, endpointId)),
          ),
        'Delivery',
      );
      if (earlier.state === DELIVERY_STATE.WAITING) {
        throw stillSendingError();
      }
      return { eventId: earlier.eventId, type: earlier.type, body: earlier.body, isRepeat: true };
    });
  }

  private sendByHand(
    principal: Principal,
    endpointId: string,
    loadMessage: (
      tx: Tx,
    ) => Promise<Pick<Delivery, 'eventId' | 'type' | 'body'> & { isRepeat?: boolean }>,
  ): Promise<WebhookDelivery> {
    assertCan(principal, PERMISSION.WEBHOOK_MANAGE);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      // Locked alone, so that two at once cannot both be the last one allowed
      const { enabledSince } = await findEndpoint(tx, endpointId, 'update');
      if (enabledSince === null) {
        throw new ConflictError(WEBHOOK_ERROR.OFF, 'This address is off. Turn it on first.');
      }
      await assertFewWaiting(tx, endpointId);
      const queued = await queueDelivery(tx, {
        ...(await loadMessage(tx)),
        orgId: principal.orgId,
        endpointId,
        createdAt: this.clock.now(),
      });
      if (!queued) {
        throw stillSendingError();
      }
      return toView(queued);
    });
  }
}

/** Locked, so nobody turns the address off halfway. */
const findEndpoint = async (tx: Tx, id: string, lock: 'share' | 'update' = 'share') =>
  firstOrNotFound(
    await tx.select().from(webhookEndpoints).where(eq(webhookEndpoints.id, id)).for(lock),
    'Webhook address',
  );

const assertFewWaiting = async (tx: Tx, endpointId: string): Promise<void> => {
  const isSentByHand = or(
    eq(webhookDeliveries.type, WEBHOOK_TEST),
    eq(webhookDeliveries.isRepeat, true),
  );
  const { waiting } = oneRow(
    await tx
      .select({ waiting: count() })
      .from(webhookDeliveries)
      .where(
        and(
          eq(webhookDeliveries.endpointId, endpointId),
          eq(webhookDeliveries.state, DELIVERY_STATE.WAITING),
          isSentByHand,
        ),
      ),
  );
  if (waiting >= MAX_SENT_BY_HAND) {
    throw new ConflictError(
      WEBHOOK_ERROR.TOO_MANY_WAITING,
      `${MAX_SENT_BY_HAND} messages are still on their way to this address. Wait for them first.`,
    );
  }
};

const stillSendingError = () =>
  new ConflictError(WEBHOOK_ERROR.STILL_SENDING, 'This one is still being sent');

const toView = ({
  id,
  type,
  createdAt,
  state,
  tries,
  responseStatus,
}: Delivery): WebhookDelivery => ({ id, event: type, createdAt, state, tries, responseStatus });
