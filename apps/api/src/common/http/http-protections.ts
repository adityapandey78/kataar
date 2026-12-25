import { normalizeIP } from '@better-auth/core/utils/ip';
import type { FastifyInstance } from 'fastify';
import type { Redis } from 'ioredis';
import { PAYMENT_PROVIDER_NAMES } from '@kataar/shared';
import { ENVIRONMENT } from '@/common/constants/environment.js';
import { countRequest, tooManyRequests } from '@/common/http/rate-limit.js';
import type { Env } from '@/config/env.js';

/** Load balancers call these constantly; limiting them would take healthy instances out of rotation. */
const HEALTH_PATHS = ['/healthz', '/readyz'];
/**
 * Come from a few provider addresses at sale speed; their signature is what keeps others out.
 * ponytail: unlimited by address; allow only the providers' published IP ranges at the edge before launch.
 */
const PAYMENT_PATHS = PAYMENT_PROVIDER_NAMES.map((name) => `/v1/webhooks/${name}`);
const UNLIMITED_PATHS = new Set([...HEALTH_PATHS, ...PAYMENT_PATHS]);

/** Headers for a JSON API: nothing may embed, sniff or frame its responses. */
export const securityHeaders = (nodeEnv: Env['NODE_ENV']): Record<string, string> => {
  const headers: Record<string, string> = {
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
    'cross-origin-resource-policy': 'same-site',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
  };
  if (nodeEnv === ENVIRONMENT.PRODUCTION) {
    headers['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
  }
  return headers;
};

/** Security headers on every response, and a per-client-address request limit backed by Valkey. */
export const registerHttpProtections = (
  fastify: FastifyInstance,
  env: Env,
  valkey: Redis,
): void => {
  const headers = securityHeaders(env.NODE_ENV);
  fastify.addHook('onSend', async (_request, reply) => {
    reply.headers(headers);
  });

  // API keys have a limit of their own as well, in PrincipalGuard. Behind a load balancer, set Fastify's trustProxy so
  // request.ip is the real client. Pages rendered by the web server all count as its one address: before launch it has
  // to pass on the visitor's, with proof.
  fastify.addHook('onRequest', async (request, reply) => {
    const path = request.url.split('?', 1)[0] ?? '';
    if (UNLIMITED_PATHS.has(path)) {
      return;
    }
    // One IPv6 client has a whole /64 network to pick addresses from, so that counts as one address.
    const wait = await countRequest(
      valkey,
      `ratelimit:ip:${normalizeIP(request.ip)}`,
      env.RATE_LIMIT_PER_MINUTE,
    );
    if (wait === 0) {
      return;
    }
    return reply
      .code(429)
      .header('retry-after', String(wait))
      .send(
        tooManyRequests(
          'Too many requests came from your network. Others who share it count too. Wait a minute, then try again.',
        ),
      );
  });
};
