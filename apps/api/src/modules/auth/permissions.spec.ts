import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { Principal } from '../../common/types/principal.js';
import { assertManager } from './permissions.js';

const user = (role: string): Principal => ({ kind: 'user', userId: 'u1', orgId: 'o1', role });
const apiKey: Principal = { kind: 'api_key', keyId: 'k1', orgId: 'o1' };

describe('assertManager', () => {
  it.each(['owner', 'admin'])('lets an %s make changes', (role) => {
    expect(() => assertManager(user(role))).not.toThrow();
  });

  it('lets an organization API key make changes (server-to-server integrations)', () => {
    expect(() => assertManager(apiKey)).not.toThrow();
  });

  it('stops a plain member', () => {
    expect(() => assertManager(user('member'))).toThrow(ForbiddenException);
  });
});
