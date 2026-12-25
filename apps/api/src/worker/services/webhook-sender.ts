import { Inject, Injectable, Logger } from '@nestjs/common';
import { addMilliseconds } from 'date-fns';
import { and, asc, eq, inArray, lte, notInArray } from 'drizzle-orm';
import { DELIVERY_STATE, MINUTE_MS } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { DB } from '@/common/db/db.js';
import { webhookDeliveries, webhookEndpoints, webhookQueue } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db } from '@/common/types/db.js';
import { signedHeaders, signingSecret } from '@/common/webhooks/signature.js';
import { ENV, type Env } from '@/config/env.js';
import { nextTryAt } from '@/worker/domain/webhook-retry.js';
import { pause, untilStopped } from '@/worker/helpers/until-stopped.js';
import { WebhookTransport } from '@/worker/services/webhook-transport.js';
import type { WebhookSenderQueued } from '@/worker/types/services.js';

const IDLE_MS = 250;
const BATCH = 20;
/** Messages on their way at once: in all, for one organization, and to one address, so that one that hangs leaves room for the others. */
// ponytail: hanging addresses of five organizations together can still fill the room; add workers, or pause an address that keeps
// hanging, when the waiting time of the queue shows it.
const MAX_ON_THE_WAY = 400;
const MAX_FOR_ONE_ORGANIZATION = 60;
const MAX_TO_ONE_ADDRESS = 20;
/** Longer than any try takes. A worker that dies with a message in hand leaves it to the next one after this. */
const LEASE_MS = MINUTE_MS;

/** Sends what is due, and decides after each try whether it arrived, is tried again, or is given up. */
@Injectable()
export class WebhookSender {
  private readonly logger = new Logger('WebhookSender');
  private readonly onTheWay = new Map<Promise<void>, WebhookSenderQueued>();

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(DB) private readonly db: Db,
    private readonly tenantDb: TenantDb,
    private readonly transport: WebhookTransport,
  ) {}

  async run(signal: AbortSignal): Promise<void> {
    await untilStopped(signal, this.logger, async () => {
      const claimed = this.onTheWay.size < MAX_ON_THE_WAY ? await this.claim() : [];
      for (const queued of claimed) {
        this.start(queued);
      }
      if (claimed.length === 0) {
        await pause(IDLE_MS, signal);
      }
    });
    await Promise.all(this.onTheWay.keys());
  }

  private start(queued: WebhookSenderQueued): void {
    const trying = this.tryOnce(queued)
      .catch((error: unknown) =>
        this.logger.error(
          `Delivery ${queued.deliveryId} is tried again later: ${describeError(error)}`,
        ),
      )
      .finally(() => this.onTheWay.delete(trying));
    this.onTheWay.set(trying, queued);
  }

  /** Takes messages that are due by making them due later: no other worker gets them, and a crash only delays them. */
  private claim(): Promise<WebhookSenderQueued[]> {
    const now = this.clock.now();
    const fullAddresses = this.withAtLeast(MAX_TO_ONE_ADDRESS, ({ endpointId }) => endpointId);
    const fullOrganizations = this.withAtLeast(MAX_FOR_ONE_ORGANIZATION, ({ orgId }) => orgId);
    const due = this.db
      .select({ id: webhookQueue.deliveryId })
      .from(webhookQueue)
      .where(
        and(
          lte(webhookQueue.dueAt, now),
          notInArray(webhookQueue.endpointId, fullAddresses),
          notInArray(webhookQueue.orgId, fullOrganizations),
        ),
      )
      .orderBy(asc(webhookQueue.dueAt))
      .limit(BATCH)
      .for('update', { skipLocked: true });
    return this.db
      .update(webhookQueue)
      .set({ dueAt: addMilliseconds(now, LEASE_MS) })
      .where(inArray(webhookQueue.deliveryId, due))
      .returning();
  }

  private withAtLeast(many: number, whose: (queued: WebhookSenderQueued) => string): string[] {
    return [...Map.groupBy(this.onTheWay.values(), whose)]
      .filter(([, sending]) => sending.length >= many)
      .map(([id]) => id);
  }

  private async tryOnce({ deliveryId, orgId }: WebhookSenderQueued): Promise<void> {
    const [message] = await this.tenantDb.withTenant(orgId, (tx) =>
      tx
        .select({
          eventId: webhookDeliveries.eventId,
          body: webhookDeliveries.body,
          tries: webhookDeliveries.tries,
          createdAt: webhookDeliveries.createdAt,
          endpointId: webhookEndpoints.id,
          url: webhookEndpoints.url,
        })
        .from(webhookDeliveries)
        .innerJoin(webhookEndpoints, eq(webhookEndpoints.id, webhookDeliveries.endpointId))
        .where(
          and(
            eq(webhookDeliveries.id, deliveryId),
            eq(webhookDeliveries.state, DELIVERY_STATE.WAITING),
          ),
        ),
    );
    if (!message) {
      return;
    } // turned off or removed a moment ago, and its place in the queue with it

    const secret = signingSecret(this.env.WEBHOOK_SIGNING_KEY, message.endpointId);
    const responseStatus = await this.transport.post(
      message.url,
      signedHeaders(secret, message.eventId, message.body, this.clock.now()),
      message.body,
    );

    const now = this.clock.now();
    const tries = message.tries + 1;
    const arrived = responseStatus !== null && responseStatus >= 200 && responseStatus < 300;
    const again = arrived
      ? null
      : nextTryAt({ tries, createdAt: message.createdAt, now, random: Math.random() });
    await this.tenantDb.withTenant(orgId, async (tx) => {
      const result = { tries, responseStatus, triedAt: now };
      // Turned off meanwhile: still say so when it arrived, and otherwise leave it given up
      const ours = arrived
        ? eq(webhookDeliveries.id, deliveryId)
        : and(
            eq(webhookDeliveries.id, deliveryId),
            eq(webhookDeliveries.state, DELIVERY_STATE.WAITING),
          );
      if (again) {
        await tx.update(webhookDeliveries).set(result).where(ours);
        await tx
          .update(webhookQueue)
          .set({ dueAt: again })
          .where(eq(webhookQueue.deliveryId, deliveryId));
        return;
      }
      await tx
        .update(webhookDeliveries)
        .set({ ...result, state: arrived ? DELIVERY_STATE.DELIVERED : DELIVERY_STATE.FAILED })
        .where(ours);
      await tx.delete(webhookQueue).where(eq(webhookQueue.deliveryId, deliveryId));
    });
  }
}
