import { Injectable } from '@nestjs/common';
import { and, eq, lt, sql } from 'drizzle-orm';
import { CLAIM_KIND, IDEMPOTENCY_STATE } from '@/common/constants/idempotency.js';
import { idempotencyKeys } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';

/** Keys are remembered for 24 hours, like most payment APIs. */
const RETENTION = sql`interval '24 hours'`;
/** An in-progress claim older than this is treated as abandoned (its process died) and can be taken over. */
const ABANDONED_AFTER = sql`interval '60 seconds'`;

export type Claim =
  | { kind: typeof CLAIM_KIND.CLAIMED }
  | { kind: typeof CLAIM_KIND.REPLAY; status: number; body: unknown }
  | { kind: typeof CLAIM_KIND.IN_PROGRESS }
  | { kind: typeof CLAIM_KIND.MISMATCH };

@Injectable()
export class IdempotencyService {
  constructor(private readonly tenantDb: TenantDb) {}

  claim(orgId: string, key: string, requestHash: string): Promise<Claim> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const match = and(eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.key, key));
      // ponytail: an expired key is deleted only when the same key comes back; add a sweeper job in apps/worker when
      // the table passes a few million rows.
      await tx
        .delete(idempotencyKeys)
        .where(and(match, lt(idempotencyKeys.createdAt, sql`now() - ${RETENTION}`)));

      const inserted = await tx
        .insert(idempotencyKeys)
        .values({ orgId, key, requestHash, state: IDEMPOTENCY_STATE.IN_PROGRESS })
        .onConflictDoNothing()
        .returning({ key: idempotencyKeys.key });
      if (inserted.length > 0) {
        return { kind: CLAIM_KIND.CLAIMED };
      }

      const [row] = await tx.select().from(idempotencyKeys).where(match).for('update');
      if (!row) {
        return { kind: CLAIM_KIND.IN_PROGRESS };
      }
      if (row.requestHash !== requestHash) {
        return { kind: CLAIM_KIND.MISMATCH };
      }
      if (row.state === IDEMPOTENCY_STATE.COMPLETED) {
        return {
          kind: CLAIM_KIND.REPLAY,
          status: row.responseStatus ?? 200,
          body: row.responseBody,
        };
      }

      const takenOver = await tx
        .update(idempotencyKeys)
        .set({ createdAt: sql`now()` })
        .where(and(match, lt(idempotencyKeys.createdAt, sql`now() - ${ABANDONED_AFTER}`)))
        .returning({ key: idempotencyKeys.key });
      return takenOver.length > 0 ? { kind: CLAIM_KIND.CLAIMED } : { kind: CLAIM_KIND.IN_PROGRESS };
    });
  }

  complete(orgId: string, key: string, status: number, body: unknown): Promise<void> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      await tx
        .update(idempotencyKeys)
        .set({
          state: IDEMPOTENCY_STATE.COMPLETED,
          responseStatus: status,
          responseBody: body ?? null,
        })
        .where(and(eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.key, key)));
    });
  }

  /** Forget the claim so the client can retry (used when the request failed unexpectedly). */
  release(orgId: string, key: string): Promise<void> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      await tx
        .delete(idempotencyKeys)
        .where(and(eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.key, key)));
    });
  }
}
