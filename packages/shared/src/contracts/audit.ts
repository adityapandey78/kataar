import type { AuditActorType } from '../constants/audit.ts';

export interface AuditEntry {
  id: string;
  createdAt: Date;
  /** One of `AUDIT_ACTIONS`, or one a newer version added. */
  action: string;
  /** The name is null when nothing of that id is left to ask. */
  actor: { type: AuditActorType; id: string | null; name: string | null };
  /** What it was done to. For a sale or a refund the order, named by its reference. */
  target: { type: string; id: string; name: string | null; orderId: string | null } | null;
  /** What else is known, depending on the action. */
  metadata: Record<string, unknown>;
}

export interface AuditLog {
  data: AuditEntry[];
  nextCursor: string | null;
}
