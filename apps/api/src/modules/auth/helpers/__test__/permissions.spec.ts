import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  ORG_ROLES,
  type OrgRole,
  type Permission,
  PERMISSIONS,
  ROLE_PERMISSIONS,
} from '@kataar/shared';
import type { Principal } from '@/common/types/principal.js';
import { assertCan, buyerScope } from '@/modules/auth/helpers/permissions.js';

const user = (role: OrgRole): Principal => ({ kind: 'user', userId: 'u1', orgId: 'o1', role });
const apiKey: Principal = { kind: 'api_key', keyId: 'k1', orgId: 'o1' };
const buyer: Principal = { kind: 'buyer', userId: 'b1', orgId: 'o1' };

const allows = (principal: Principal, permission: Permission): boolean => {
  try {
    assertCan(principal, permission);
    return true;
  } catch (error) {
    expect(error).toBeInstanceOf(ForbiddenException);
    return false;
  }
};
const refusal = (principal: Principal, permission: Permission): unknown => {
  try {
    assertCan(principal, permission);
  } catch (error) {
    return (error as ForbiddenException).getResponse();
  }
  throw new Error(`Not refused: ${permission}`);
};
const allowedTo = (principal: Principal) =>
  PERMISSIONS.filter((permission) => allows(principal, permission));

describe('assertCan', () => {
  it.each(ORG_ROLES)('gives %s exactly what the shared table lists', (role) => {
    expect(allowedTo(user(role))).toEqual(ROLE_PERMISSIONS[role]);
  });

  it('lets an API key run the business but not decide who has access to it or where the money goes', () => {
    expect(allowedTo(apiKey)).toEqual([
      'catalog.write',
      'sale.operate',
      'order.read',
      'order.refund',
      'payout.read',
    ]);
  });

  it('never lets a buyer act for the organization', () => {
    expect(allowedTo(buyer)).toEqual([]);
  });

  it('tells a person who can help, and a program which permission is missing', () => {
    expect(refusal(user('support'), 'catalog.write')).toMatchObject({
      message: expect.stringContaining('Your role'),
      details: { permission: 'catalog.write' },
    });
    expect(refusal(apiKey, 'team.manage')).toMatchObject({
      message: expect.stringContaining('API key'),
      details: { permission: 'team.manage' },
    });
  });
});

describe('buyerScope', () => {
  it('limits a buyer to their own purchases', () => {
    expect(buyerScope(buyer, 'sale.operate')).toBe('b1');
  });

  it('does not limit staff who may and API keys', () => {
    expect([
      buyerScope(user('event_manager'), 'sale.operate'),
      buyerScope(apiKey, 'sale.operate'),
    ]).toEqual([null, null]);
  });

  it('refuses staff who may not', () => {
    expect(() => buyerScope(user('gate_staff'), 'sale.operate')).toThrow(ForbiddenException);
  });
});
