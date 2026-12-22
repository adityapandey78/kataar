import type { FastifyRequest } from 'fastify';

/** Who is calling, and on behalf of which organization. Set by PrincipalGuard, or BuyerGuard in the storefront. */
export type Principal =
  | { kind: 'user'; userId: string; orgId: string; role: string }
  | { kind: 'api_key'; keyId: string; orgId: string }
  /** Someone buying from this organization's store. Not a member of it: sees and changes only their own purchases. */
  | { kind: 'buyer'; userId: string; orgId: string };

export type Buyer = Extract<Principal, { kind: 'buyer' }>;

export interface AuthedRequest extends FastifyRequest {
  principal?: Principal;
}
