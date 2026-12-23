import type { AuditAction, AuditTargetType } from '@kataar/shared';

export type AuditActor =
  | { type: 'user'; id: string }
  | { type: 'api_key'; id: string }
  | { type: 'system'; id?: undefined };

export interface AuditEventInput {
  actor: AuditActor;
  action: AuditAction;
  target?: { type: AuditTargetType; id: string };
  metadata?: Record<string, unknown>;
}
