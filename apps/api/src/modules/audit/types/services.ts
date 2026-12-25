import type { AuditEntry } from '@kataar/shared';
import type { auditEvents } from '@/common/db/schema/index.js';

export type AuditEventRow = typeof auditEvents.$inferSelect;

export type AuditEntryTarget = NonNullable<AuditEntry['target']>;
