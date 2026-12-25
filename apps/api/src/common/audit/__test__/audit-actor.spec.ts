import { describe, expect, it } from 'vitest';
import { auditActorFor } from '@/common/audit/audit-actor.js';

describe('auditActorFor', () => {
  it('records a signed-in user by user id', () => {
    expect(auditActorFor({ kind: 'user', userId: 'u1', orgId: 'o1', role: 'owner' })).toEqual({
      type: 'user',
      id: 'u1',
    });
  });

  it('records an API key by key id', () => {
    expect(auditActorFor({ kind: 'api_key', keyId: 'k1', orgId: 'o1' })).toEqual({
      type: 'api_key',
      id: 'k1',
    });
  });
});
