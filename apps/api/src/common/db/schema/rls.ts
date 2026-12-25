import { type SQL, sql } from 'drizzle-orm';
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
 * Lets a signed-in buyer find their own rows in every store, inside a transaction that sets `app.user_id` and no
 * organization. Read only: writing still needs the organization.
 */
export const buyerReads = (buyerId: AnyPgColumn) =>
  pgPolicy('buyer_reads_own', {
    for: 'select',
    to: appRole,
    using: sql`${buyerId} = nullif(current_setting('app.user_id', true), '')::uuid`,
  });

/**
 * Lets anyone read what is on sale in every store, inside a transaction that sets `app.audience` and no organization.
 * Read only. `published` must leave out drafts.
 */
export const publicReads = (published: SQL) =>
  pgPolicy('public_reads_published', {
    for: 'select',
    to: appRole,
    using: sql`current_setting('app.audience', true) = 'public' and ${published}`,
  });

/** What belongs to a person and to no store: only a transaction that sets `app.user_id` to theirs sees or changes it (`TenantDb.asBuyer`). */
export const personOwns = (userId: AnyPgColumn) =>
  pgPolicy('person_owns', {
    for: 'all',
    to: appRole,
    using: sql`${userId} = nullif(current_setting('app.user_id', true), '')::uuid`,
    withCheck: sql`${userId} = nullif(current_setting('app.user_id', true), '')::uuid`,
  });

/** Lets Kataar do for people what they asked it for, whoever they are (`TenantDb.asKataar`). */
export const kataarServes = () =>
  pgPolicy('kataar_serves', {
    for: 'all',
    to: appRole,
    using: sql`current_setting('app.audience', true) = 'kataar'`,
    withCheck: sql`current_setting('app.audience', true) = 'kataar'`,
  });

/** Lets Kataar's own commands read across organizations, in the few tables that hold what waits for somebody here (`TenantDb.asOperator`). Read only. */
export const operatorReads = () =>
  pgPolicy('operator_reads', {
    for: 'select',
    to: appRole,
    using: sql`current_setting('app.audience', true) = 'operator'`,
  });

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
