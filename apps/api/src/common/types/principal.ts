import type { FastifyRequest } from 'fastify';
import type { OrgRole } from '@kataar/shared';
import { PRINCIPAL_KIND } from '@/common/constants/principal.js';

/** Who is calling, and on behalf of which organization. Set by PrincipalGuard, or BuyerGuard in the storefront. */
export type Principal =
  | { kind: typeof PRINCIPAL_KIND.USER; userId: string; orgId: string; role: OrgRole }
  | { kind: typeof PRINCIPAL_KIND.API_KEY; keyId: string; orgId: string }
  /** Someone buying from this organization's store. Not a member of it: sees and changes only their own purchases. */
  | { kind: typeof PRINCIPAL_KIND.BUYER; userId: string; orgId: string };

export type Buyer = Extract<Principal, { kind: typeof PRINCIPAL_KIND.BUYER }>;

/** A signed-in person, whether or not they belong to an organization. Set by SessionGuard. */
export interface SignedIn {
  userId: string;
  name: string;
  email: string;
  activeOrgId: string | null;
}

export interface AuthedRequest extends FastifyRequest {
  principal?: Principal;
  signedIn?: SignedIn;
}
