import type { Principal } from '@/common/types/principal.js';
import type { AuditActor } from '@/common/audit/audit.types.js';

export const auditActorFor = (principal: Principal): AuditActor => {
  switch (principal.kind) {
    case 'user':
    case 'buyer':
      return { type: 'user', id: principal.userId };
    case 'api_key':
      return { type: 'api_key', id: principal.keyId };
  }
};
