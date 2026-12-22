import { sql } from 'drizzle-orm';
import { type AnyPgColumn, pgPolicy, pgRole, uuid } from 'drizzle-orm/pg-core';
import { organization } from '@/common/db/schema/auth.js';

/** The role the API connects as. Created by infra/postgres/initdb, never by migrations. */
export const appRole = pgRole('kataar_app').existing();

/**
 * The `org_id` column every tenant table has. Deleting an organization deletes its rows, except money records
 * (`restrict`), which must outlive it.
 */
export const tenantOrgId = (onDelete: 'cascade' | 'restrict' = 'cascade') =>
  uuid('org_id')
    .notNull()
    .references(() => organization.id, { onDelete });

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
