import { sql } from 'drizzle-orm';
import { pgPolicy, pgRole, type AnyPgColumn } from 'drizzle-orm/pg-core';

/** The role the API connects as. Created by infra/postgres/initdb, never by migrations. */
export const appRole = pgRole('kataar_app').existing();

/**
 * Tenant isolation: a row is visible and writable only inside a transaction whose
 * `app.org_id` setting matches the row's org. With the setting absent or empty, nothing matches (fail closed).
 */
export const tenantIsolation = (orgId: AnyPgColumn) =>
  pgPolicy('tenant_isolation', {
    for: 'all',
    to: appRole,
    using: sql`${orgId} = nullif(current_setting('app.org_id', true), '')::uuid`,
    withCheck: sql`${orgId} = nullif(current_setting('app.org_id', true), '')::uuid`,
  });
