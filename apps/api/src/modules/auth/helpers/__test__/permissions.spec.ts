import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { Principal } from '@/common/types/principal.js';
import { assertManager, buyerScope } from '@/modules/auth/helpers/permissions.js';

const user = (role: string): Principal => ({ kind: 'user', userId: 'u1', orgId: 'o1', role });
const apiKey: Principal = { kind: 'api_key', keyId: 'k1', orgId: 'o1' };
const buyer: Principal = { kind: 'buyer', userId: 'b1', orgId: 'o1' };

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

  it('stops a buyer', () => {
    expect(() => assertManager(buyer)).toThrow(ForbiddenException);
  });
});

describe('buyerScope', () => {
  it('limits a buyer to their own purchases', () => {
    expect(buyerScope(buyer)).toBe('b1');
  });

  it('does not limit managers and API keys', () => {
    expect([buyerScope(user('owner')), buyerScope(apiKey)]).toEqual([null, null]);
  });

  it('refuses a plain member', () => {
    expect(() => buyerScope(user('member'))).toThrow(ForbiddenException);
  });
});
