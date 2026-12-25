import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, desc, eq, isNotNull } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  AUDIT_TARGET_TYPE,
  type AuditAction,
  DELIVERY_STATE,
  MAX_WEBHOOKS,
  type NewWebhook,
  PERMISSION,
  WEBHOOK_ERROR,
  type WebhookView,
} from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK } from '@/common/clock/clock.js';
import { oneRow } from '@/common/db/db.js';
import { lockUntilCommit } from '@/common/db/lock-until-commit.js';
import { webhookDeliveries, webhookEndpoints, webhookQueue } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError, DomainError } from '@/common/errors/domain-error.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { addressProblem } from '@/common/webhooks/public-address.js';
import { signingSecret } from '@/common/webhooks/signature.js';
import { ENV, type Env } from '@/config/env.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import type { CreateWebhookDto, UpdateWebhookDto } from '@/modules/webhooks/dto/webhook.dto.js';
import type { Endpoint } from '@/modules/webhooks/types/services.js';

/** The addresses an organization's software listens on. */
@Injectable()
export class WebhooksService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
  ) {}

  list(principal: Principal): Promise<WebhookView[]> {
    assertCan(principal, PERMISSION.WEBHOOK_MANAGE);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const endpoints = await tx.select().from(webhookEndpoints).orderBy(asc(webhookEndpoints.id));
      const views: WebhookView[] = [];
      for (const endpoint of endpoints) {
        views.push(await view(tx, endpoint));
      } // at most MAX_WEBHOOKS
      return views;
    });
  }

  get(principal: Principal, id: string): Promise<WebhookView> {
    assertCan(principal, PERMISSION.WEBHOOK_MANAGE);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const [endpoint] = await tx
        .select()
        .from(webhookEndpoints)
        .where(eq(webhookEndpoints.id, id));
      return view(tx, found(endpoint));
    });
  }

  create(principal: Principal, { url, events }: CreateWebhookDto): Promise<NewWebhook> {
    assertCan(principal, PERMISSION.WEBHOOK_MANAGE);
    assertReachable(url);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      await lockUntilCommit(tx, principal.orgId);
      const { existing } = oneRow(await tx.select({ existing: count() }).from(webhookEndpoints));
      if (existing >= MAX_WEBHOOKS) {
        throw new ConflictError(
          WEBHOOK_ERROR.TOO_MANY,
          `You can have at most ${MAX_WEBHOOKS} addresses. Remove one first.`,
        );
      }
      const now = this.clock.now();
      const endpoint = oneRow(
        await tx
          .insert(webhookEndpoints)
          .values({ orgId: principal.orgId, url, events, enabledSince: now, createdAt: now })
          .returning(),
      );
      await this.record(tx, principal, endpoint, AUDIT_ACTION.WEBHOOK_CREATED);
      return {
        ...(await view(tx, endpoint)),
        secret: signingSecret(this.env.WEBHOOK_SIGNING_KEY, endpoint.id),
      };
    });
  }

  update(
    principal: Principal,
    id: string,
    { url, events, enabled }: UpdateWebhookDto,
  ): Promise<WebhookView> {
    assertCan(principal, PERMISSION.WEBHOOK_MANAGE);
    if (url !== undefined) {
      assertReachable(url);
    }
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const [locked] = await tx
        .select()
        .from(webhookEndpoints)
        .where(eq(webhookEndpoints.id, id))
        .for('update');
      const before = found(locked);
      const wasEnabled = before.enabledSince !== null;
      const after: Endpoint = {
        ...before,
        url: url ?? before.url,
        events: events ?? before.events,
      };
      if (enabled !== undefined && enabled !== wasEnabled) {
        after.enabledSince = enabled ? this.clock.now() : null;
      }
      await tx.update(webhookEndpoints).set(after).where(eq(webhookEndpoints.id, id));

      if (
        after.url !== before.url ||
        after.events.toSorted().join() !== before.events.toSorted().join()
      ) {
        await this.record(tx, principal, after, AUDIT_ACTION.WEBHOOK_UPDATED);
      }
      if (after.enabledSince !== before.enabledSince) {
        await this.record(
          tx,
          principal,
          after,
          after.enabledSince ? AUDIT_ACTION.WEBHOOK_TURNED_ON : AUDIT_ACTION.WEBHOOK_TURNED_OFF,
        );
      }
      if (after.enabledSince === null) {
        await stopSending(tx, id);
      }
      return view(tx, after);
    });
  }

  remove(principal: Principal, id: string): Promise<void> {
    assertCan(principal, PERMISSION.WEBHOOK_MANAGE);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const [removed] = await tx
        .delete(webhookEndpoints)
        .where(eq(webhookEndpoints.id, id))
        .returning();
      await this.record(tx, principal, found(removed), AUDIT_ACTION.WEBHOOK_REMOVED);
    });
  }

  private record(
    tx: Tx,
    principal: Principal,
    { id, url }: Endpoint,
    action: AuditAction,
  ): Promise<void> {
    // The host only: the rest of an address may hold a token
    return this.audit.record(tx, principal.orgId, {
      actor: auditActorFor(principal),
      action,
      target: { type: AUDIT_TARGET_TYPE.WEBHOOK, id },
      metadata: { host: new URL(url).host },
    });
  }
}

/** An address that is off gets nothing, not even what was still waiting. */
const stopSending = async (tx: Tx, endpointId: string): Promise<void> => {
  await tx
    .update(webhookDeliveries)
    .set({ state: DELIVERY_STATE.FAILED })
    .where(
      and(
        eq(webhookDeliveries.endpointId, endpointId),
        eq(webhookDeliveries.state, DELIVERY_STATE.WAITING),
      ),
    );
  await tx.delete(webhookQueue).where(eq(webhookQueue.endpointId, endpointId));
};

const view = async (
  tx: Tx,
  { id, url, events, enabledSince, createdAt }: Endpoint,
): Promise<WebhookView> => {
  const [last] = await tx
    .select({ state: webhookDeliveries.state, triedAt: webhookDeliveries.triedAt })
    .from(webhookDeliveries)
    .where(and(eq(webhookDeliveries.endpointId, id), isNotNull(webhookDeliveries.triedAt)))
    .orderBy(desc(webhookDeliveries.id))
    .limit(1);
  return {
    id,
    url,
    events,
    enabled: enabledSince !== null,
    createdAt,
    lastDelivery: last?.triedAt ? { state: last.state, triedAt: last.triedAt } : null,
  };
};

const found = (endpoint: Endpoint | undefined): Endpoint => {
  if (!endpoint) {
    throw new NotFoundException('Webhook address not found');
  }
  return endpoint;
};

const assertReachable = (url: string): void => {
  const problem = addressProblem(url);
  if (problem) {
    throw new DomainError(WEBHOOK_ERROR.ADDRESS_REFUSED, problem);
  }
};
