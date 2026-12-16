import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import type { Db } from '../src/common/db/db.js';
import * as schema from '../src/common/db/schema/index.js';
import { auditEvents, idempotencyKeys } from '../src/common/db/schema/index.js';
import { TenantDb } from '../src/common/db/tenant-db.service.js';
import { seedOrganizations } from './support.js';

const event = (orgId: string, action: string) => ({ orgId, actorType: 'system' as const, action });

describe('row-level security (tenant isolation)', () => {
  // One connection, so every query below reuses it: proves the org setting never outlives its transaction.
  const pool = new Pool({ connectionString: inject('databaseUrl'), max: 1 });
  const db: Db = drizzle(pool, { schema });
  const tenantDb = new TenantDb(db);
  let orgA: string;
  let orgB: string;

  beforeAll(async () => {
    [orgA = '', orgB = ''] = await seedOrganizations(2);
    await tenantDb.withTenant(orgA, (tx) => tx.insert(auditEvents).values(event(orgA, 'a.happened')));
    await tenantDb.withTenant(orgB, (tx) => tx.insert(auditEvents).values(event(orgB, 'b.happened')));
  });

  afterAll(() => pool.end());

  it('shows each org only its own rows', async () => {
    const seenByA = await tenantDb.withTenant(orgA, (tx) => tx.select().from(auditEvents));
    const seenByB = await tenantDb.withTenant(orgB, (tx) => tx.select().from(auditEvents));

    expect(seenByA.map((e) => e.orgId)).toEqual([orgA]);
    expect(seenByB.map((e) => e.orgId)).toEqual([orgB]);
  });

  it('refuses to write a row for another org', async () => {
    await expect(
      tenantDb.withTenant(orgA, (tx) => tx.insert(auditEvents).values(event(orgB, 'smuggled'))),
    ).rejects.toMatchObject({ cause: { message: expect.stringMatching(/violates row-level security policy/) } });
  });

  it('shows nothing when no org is set, including on a connection that served a tenant before', async () => {
    expect(await db.select().from(auditEvents)).toEqual([]);
    expect(await db.select().from(idempotencyKeys)).toEqual([]);
  });

  it('only updates the current org rows', async () => {
    const updated = await tenantDb.withTenant(orgA, (tx) =>
      tx.update(auditEvents).set({ action: 'tampered' }).returning({ orgId: auditEvents.orgId }),
    );
    expect(updated.every((row) => row.orgId === orgA)).toBe(true);

    const seenByB = await tenantDb.withTenant(orgB, (tx) => tx.select().from(auditEvents));
    expect(seenByB.map((e) => e.action)).toEqual(['b.happened']);
  });

  it('does not let the app role switch row-level security off', async () => {
    await expect(pool.query('alter table audit_events disable row level security')).rejects.toThrow(
      /must be owner/,
    );
  });
});
