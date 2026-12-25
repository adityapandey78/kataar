import type { AuditEntry } from '@kataar/shared';
import type { auditEvents } from '@/common/db/schema/index.js';

export type Row = typeof auditEvents.$inferSelect;

export type Target = NonNullable<AuditEntry['target']>;
