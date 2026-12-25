import { Injectable } from '@nestjs/common';
import { and, desc, eq, gte, inArray, lt, notInArray, type SQL, sql } from 'drizzle-orm';
import {
  AUDIT_ACTIONS,
  AUDIT_ACTOR_TYPE,
  AUDIT_TARGET_TYPE,
  type AuditEntry,
  type AuditFilter,
  type AuditLog,
  type AuditTargetType,
  NOT_SALES,
  PERMISSION,
  referenceOf,
} from '@kataar/shared';
import type { Tx } from '@/common/db/db.js';
import { apikey, auditEvents, checkouts, events, user, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Principal } from '@/common/types/principal.js';
import { type AuditQueryDto, SYSTEM } from '@/modules/audit/dto/audit-query.dto.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';

type Row = typeof auditEvents.$inferSelect;
type Target = NonNullable<AuditEntry['target']>;

/** What was done in an organization and by whom, newest first, in names instead of ids. */
@Injectable()
export class AuditLogService {
  constructor(private readonly tenantDb: TenantDb) {}

  list(
    principal: Principal,
    { limit, cursor, from, to, actor, kind }: AuditQueryDto,
  ): Promise<AuditLog> {
    assertCan(principal, PERMISSION.AUDIT_READ);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const last = sql`(select last.created_at, last.id from ${auditEvents} last where last.id = ${cursor})`;
      // One more than asked for, to know whether there is a next page
      const found = await tx
        .select()
        .from(auditEvents)
        .where(
          and(
            by(actor),
            ofKind(kind),
            from === undefined ? undefined : gte(auditEvents.createdAt, new Date(from)),
            to === undefined ? undefined : lt(auditEvents.createdAt, new Date(to)),
            cursor === undefined
              ? undefined
              : sql`(${auditEvents.createdAt}, ${auditEvents.id}) < ${last}`,
          ),
        )
        .orderBy(desc(auditEvents.createdAt), desc(auditEvents.id))
        .limit(limit + 1);
      const rows = found.slice(0, limit);
      return {
        data: await named(tx, rows),
        nextCursor: found.length > limit ? (rows.at(-1)?.id ?? null) : null,
      };
    });
  }
}

const by = (actor: string | undefined): SQL | undefined => {
  if (actor === undefined) {
    return undefined;
  }
  return actor === SYSTEM ? eq(auditEvents.actorType, SYSTEM) : eq(auditEvents.actorId, actor);
};

const ofKind = (kind: AuditFilter | undefined): SQL | undefined => {
  if (kind === undefined) {
    return undefined;
  }
  if (kind === NOT_SALES) {
    return notInArray(auditEvents.action, [...AUDIT_ACTIONS.sales]);
  }
  const wanted: readonly string[] = AUDIT_ACTIONS[kind];
  return inArray(auditEvents.action, wanted);
};

/** Names as they are now. Someone who left the team keeps theirs. */
const named = async (tx: Tx, rows: Row[]): Promise<AuditEntry[]> => {
  const said = (row: Row, key: string) =>
    typeof row.metadata[key] === 'string' ? row.metadata[key] : null;
  const targetsOf = (type: string) =>
    rows.flatMap((row) => (row.targetType === type && row.targetId ? [row.targetId] : []));
  const actorsOf = (type: Row['actorType']) =>
    rows.flatMap((row) => (row.actorType === type && row.actorId ? [row.actorId] : []));

  const people = await namesOf(
    tx,
    user,
    sql<string>`coalesce(nullif(${user.name}, ''), ${user.email})`,
    [...actorsOf(AUDIT_ACTOR_TYPE.USER), ...rows.flatMap((row) => said(row, 'userId') ?? [])],
  );
  const keys = await namesOf(
    tx,
    apikey,
    sql<string>`${apikey.name}`,
    actorsOf(AUDIT_ACTOR_TYPE.API_KEY),
  );
  const shows = await namesOf(tx, events, sql<string>`${events.name}`, targetsOf('event'));
  const places = await namesOf(tx, venues, sql<string>`${venues.name}`, targetsOf('venue'));
  const orders = await ordersOf(
    tx,
    rows.flatMap((row) => said(row, 'checkoutId') ?? []),
  );

  const targetOf = (row: Row): Target | null => {
    const { targetType: type, targetId: id } = row;
    if (type === null || id === null) {
      return null;
    }
    const plain = (name: string | null | undefined): Target => ({
      type,
      id,
      name: name ?? null,
      orderId: null,
    });
    switch (type as AuditTargetType) {
      case AUDIT_TARGET_TYPE.EVENT:
        return plain(shows.get(id));
      case AUDIT_TARGET_TYPE.VENUE:
        return plain(places.get(id));
      case AUDIT_TARGET_TYPE.GREETING:
        // One that was taken away is gone too
        return plain(said(row, 'performer'));
      case AUDIT_TARGET_TYPE.MEMBER:
        return plain(people.get(said(row, 'userId') ?? ''));
      case AUDIT_TARGET_TYPE.API_KEY:
        // A revoked key is gone, so its name was written down
        return plain(said(row, 'name'));
      case AUDIT_TARGET_TYPE.BOOKING:
      case AUDIT_TARGET_TYPE.REFUND: {
        const orderId = said(row, 'holdId') ?? orders.get(said(row, 'checkoutId') ?? '') ?? null;
        return { type, id, name: orderId && referenceOf(orderId), orderId };
      }
      case AUDIT_TARGET_TYPE.INVITATION:
      case AUDIT_TARGET_TYPE.ORGANIZATION:
      case AUDIT_TARGET_TYPE.PAYOUT:
      case AUDIT_TARGET_TYPE.PAYOUT_ACCOUNT:
      case AUDIT_TARGET_TYPE.WEBHOOK:
        return plain(null);
    }
  };
  const actorName = ({ actorType, actorId }: Row): string | null => {
    switch (actorType) {
      case AUDIT_ACTOR_TYPE.USER:
        return people.get(actorId ?? '') ?? null;
      case AUDIT_ACTOR_TYPE.API_KEY:
        return keys.get(actorId ?? '') ?? null;
      case AUDIT_ACTOR_TYPE.SYSTEM:
        return null;
    }
  };
  return rows.map((row) => ({
    id: row.id,
    createdAt: row.createdAt,
    action: row.action,
    actor: { type: row.actorType, id: row.actorId, name: actorName(row) },
    target: targetOf(row),
    metadata: row.metadata,
  }));
};

const namesOf = async (
  tx: Tx,
  table: typeof user | typeof apikey | typeof events | typeof venues,
  name: SQL<string>,
  ids: string[],
): Promise<Map<string, string>> => {
  if (ids.length === 0) {
    return new Map();
  }
  const rows = await tx.select({ id: table.id, name }).from(table).where(inArray(table.id, ids));
  return new Map(rows.map((row) => [row.id, row.name]));
};

/** The order of each checkout. */
const ordersOf = async (tx: Tx, checkoutIds: string[]): Promise<Map<string, string>> => {
  if (checkoutIds.length === 0) {
    return new Map();
  }
  const rows = await tx
    .select({ id: checkouts.id, orderId: checkouts.holdId })
    .from(checkouts)
    .where(inArray(checkouts.id, checkoutIds));
  return new Map(rows.map((row) => [row.id, row.orderId]));
};
