import type { FastifyRequest } from 'fastify';

/** Who is calling, and on behalf of which organization. Set by PrincipalGuard. */
export type Principal =
  | { kind: 'user'; userId: string; orgId: string; role: string }
  | { kind: 'api_key'; keyId: string; orgId: string };

export interface AuthedRequest extends FastifyRequest {
  principal?: Principal;
}
