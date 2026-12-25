import { AUDIT_ACTOR_TYPE } from '@kataar/shared';
import type { AuditActor } from '@/common/audit/audit.types.js';
import { PRINCIPAL_KIND } from '@/common/constants/principal.js';
import type { Principal } from '@/common/types/principal.js';

export const auditActorFor = (principal: Principal): AuditActor => {
  switch (principal.kind) {
    case PRINCIPAL_KIND.USER:
    case PRINCIPAL_KIND.BUYER:
      return { type: AUDIT_ACTOR_TYPE.USER, id: principal.userId };
    case PRINCIPAL_KIND.API_KEY:
      return { type: AUDIT_ACTOR_TYPE.API_KEY, id: principal.keyId };
  }
};
