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
import { apikey, auditEvents, checkouts, events, user, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { toPage } from '@/common/db/to-page.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import type { AuditQueryDto } from '@/modules/audit/dto/audit-query.dto.js';
import type { AuditEventRow, AuditEntryTarget } from '@/modules/audit/types/services.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';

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
      const found = await tx
        .select()
        .from(auditEvents)
        .where(
          and(
            isByActor(actor),
            isOfKind(kind),
            from === undefined ? undefined : gte(auditEvents.createdAt, new Date(from)),
            to === undefined ? undefined : lt(auditEvents.createdAt, new Date(to)),
            cursor === undefined
              ? undefined
              : sql`(${auditEvents.createdAt}, ${auditEvents.id}) < ${last}`,
          ),
        )
        .orderBy(desc(auditEvents.createdAt), desc(auditEvents.id))
        .limit(limit + 1);
      const { page, nextCursor } = toPage(found, limit);
      const names = await loadNames(tx, page);
      return { data: page.map((row) => toEntry(row, names)), nextCursor };
    });
  }
}

const isByActor = (actor: string | undefined): SQL | undefined => {
  if (actor === undefined) {
    return undefined;
  }
  return actor === AUDIT_ACTOR_TYPE.SYSTEM
    ? eq(auditEvents.actorType, AUDIT_ACTOR_TYPE.SYSTEM)
    : eq(auditEvents.actorId, actor);
};

const isOfKind = (kind: AuditFilter | undefined): SQL | undefined => {
  if (kind === undefined) {
    return undefined;
  }
  if (kind === NOT_SALES) {
    return notInArray(auditEvents.action, [...AUDIT_ACTIONS.sales]);
  }
  const actions: readonly string[] = AUDIT_ACTIONS[kind];
  return inArray(auditEvents.action, actions);
};

/** Names as they are now. Someone who left the team keeps theirs. */
const loadNames = async (tx: Tx, rows: AuditEventRow[]) => {
  const actorIds = (type: AuditEventRow['actorType']) =>
    rows.flatMap((row) => (row.actorType === type && row.actorId ? [row.actorId] : []));
  const targetIds = (type: AuditTargetType) =>
    rows.flatMap((row) => (row.targetType === type && row.targetId ? [row.targetId] : []));
  const metadataIds = (key: string) => rows.flatMap((row) => readText(row, key) ?? []);

  return {
    people: await loadById(
      tx,
      user,
      sql<string>`coalesce(nullif(${user.name}, ''), ${user.email})`,
      [...actorIds(AUDIT_ACTOR_TYPE.USER), ...metadataIds('userId')],
    ),
    apiKeys: await loadById(
      tx,
      apikey,
      sql<string>`${apikey.name}`,
      actorIds(AUDIT_ACTOR_TYPE.API_KEY),
    ),
    events: await loadById(
      tx,
      events,
      sql<string>`${events.name}`,
      targetIds(AUDIT_TARGET_TYPE.EVENT),
    ),
    venues: await loadById(
      tx,
      venues,
      sql<string>`${venues.name}`,
      targetIds(AUDIT_TARGET_TYPE.VENUE),
    ),
    orderIds: await loadById(
      tx,
      checkouts,
      sql<string>`${checkouts.holdId}`,
      metadataIds('checkoutId'),
    ),
  };
};
type Names = Awaited<ReturnType<typeof loadNames>>;

const loadById = async (
  tx: Tx,
  table: typeof user | typeof apikey | typeof events | typeof venues | typeof checkouts,
  value: SQL<string>,
  ids: string[],
): Promise<Map<string, string>> => {
  if (ids.length === 0) {
    return new Map();
  }
  const rows = await tx.select({ id: table.id, value }).from(table).where(inArray(table.id, ids));
  return new Map(rows.map((row) => [row.id, row.value]));
};

const toEntry = (row: AuditEventRow, names: Names): AuditEntry => ({
  id: row.id,
  createdAt: row.createdAt,
  action: row.action,
  actor: { type: row.actorType, id: row.actorId, name: findActorName(row, names) },
  target: toTarget(row, names),
  metadata: row.metadata,
});

const findActorName = ({ actorType, actorId }: AuditEventRow, names: Names): string | null => {
  switch (actorType) {
    case AUDIT_ACTOR_TYPE.USER:
      return names.people.get(actorId ?? '') ?? null;
    case AUDIT_ACTOR_TYPE.API_KEY:
      return names.apiKeys.get(actorId ?? '') ?? null;
    case AUDIT_ACTOR_TYPE.SYSTEM:
      return null;
  }
};

const toTarget = (row: AuditEventRow, names: Names): AuditEntryTarget | null => {
  const { targetType: type, targetId: id } = row;
  if (type === null || id === null) {
    return null;
  }
  const withName = (name: string | null | undefined): AuditEntryTarget => ({
    type,
    id,
    name: name ?? null,
    orderId: null,
  });
  switch (type as AuditTargetType) {
    case AUDIT_TARGET_TYPE.EVENT:
      return withName(names.events.get(id));
    case AUDIT_TARGET_TYPE.VENUE:
      return withName(names.venues.get(id));
    case AUDIT_TARGET_TYPE.GREETING:
      // One that was taken away is gone too
      return withName(readText(row, 'performer'));
    case AUDIT_TARGET_TYPE.MEMBER:
      return withName(names.people.get(readText(row, 'userId') ?? ''));
    case AUDIT_TARGET_TYPE.API_KEY:
      // A revoked key is gone, so its name was written down
      return withName(readText(row, 'name'));
    case AUDIT_TARGET_TYPE.BOOKING:
    case AUDIT_TARGET_TYPE.REFUND: {
      const checkoutId = readText(row, 'checkoutId') ?? '';
      const orderId = readText(row, 'holdId') ?? names.orderIds.get(checkoutId) ?? null;
      return { type, id, name: orderId && referenceOf(orderId), orderId };
    }
    case AUDIT_TARGET_TYPE.INVITATION:
    case AUDIT_TARGET_TYPE.ORGANIZATION:
    case AUDIT_TARGET_TYPE.PAYOUT:
    case AUDIT_TARGET_TYPE.PAYOUT_ACCOUNT:
    case AUDIT_TARGET_TYPE.WEBHOOK:
      return withName(null);
  }
};

const readText = ({ metadata }: AuditEventRow, key: string): string | null =>
  typeof metadata[key] === 'string' ? metadata[key] : null;
