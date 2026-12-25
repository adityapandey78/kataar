import { AUDIT_ACTOR_TYPE, type AuditAction, type AuditTargetType } from '@kataar/shared';

export type AuditActor =
  | { type: typeof AUDIT_ACTOR_TYPE.USER; id: string }
  | { type: typeof AUDIT_ACTOR_TYPE.API_KEY; id: string }
  | { type: typeof AUDIT_ACTOR_TYPE.SYSTEM; id?: undefined };

export interface AuditEventInput {
  actor: AuditActor;
  action: AuditAction;
  target?: { type: AuditTargetType; id: string };
  metadata?: Record<string, unknown>;
}
