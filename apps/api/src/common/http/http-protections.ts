import { Logger } from '@nestjs/common';
import type { FastifyInstance } from 'fastify';
import type { Redis } from 'ioredis';
import { PAYMENT_PROVIDER_NAMES } from '@kataar/shared';
import type { Env } from '@/config/env.js';
import { incrementWithExpiry } from '@/common/cache/valkey.module.js';
import { describeError } from '@/common/errors/describe-error.js';

const RATE_LIMIT_WINDOW_SECONDS = 60;
/** Load balancers call these constantly; limiting them would take healthy instances out of rotation. */
const HEALTH_PATHS = ['/healthz', '/readyz'];
/**
 * Come from a few provider addresses at sale speed; their signature is what keeps others out.
 * ponytail: unlimited by address; allow only the providers' published IP ranges at the edge before launch.
 */
const PAYMENT_PATHS = PAYMENT_PROVIDER_NAMES.map((name) => `/v1/webhooks/${name}`);
const UNLIMITED_PATHS = new Set([...HEALTH_PATHS, ...PAYMENT_PATHS]);

/** Headers for a JSON API: nothing may embed, sniff or frame its responses. */
export function securityHeaders(nodeEnv: Env['NODE_ENV']): Record<string, string> {
  const headers: Record<string, string> = {
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
    'cross-origin-resource-policy': 'same-site',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
  };
  if (nodeEnv === 'production') headers['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
  return headers;
}

/** Security headers on every response, and a per-client-address request limit backed by Valkey. */
export function registerHttpProtections(fastify: FastifyInstance, env: Env, valkey: Redis): void {
  const headers = securityHeaders(env.NODE_ENV);
  fastify.addHook('onSend', async (_request, reply) => {
    reply.headers(headers);
  });

  const limit = env.RATE_LIMIT_PER_MINUTE;
  if (limit === 0) return;
  const logger = new Logger('RateLimit');

  // ponytail: one fixed 60 s window per client address. Per-API-key and sliding limits come with Shield
  // (PLAN.md, phase 5). Behind a load balancer, set Fastify's trustProxy so request.ip is the real client. Pages
  // rendered by the web server all count as its one address: before launch it has to pass on the visitor's, with proof.
  fastify.addHook('onRequest', async (request, reply) => {
    const path = request.url.split('?', 1)[0] ?? '';
    if (UNLIMITED_PATHS.has(path)) return;
    const key = `ratelimit:ip:${request.ip}`;
    try {
      const count = await incrementWithExpiry(valkey, key, RATE_LIMIT_WINDOW_SECONDS);
      if (count <= limit) return;
      const retryAfter = Math.max(1, await valkey.ttl(key));
      return reply
        .code(429)
        .header('retry-after', String(retryAfter))
        .send({ statusCode: 429, code: 'rate_limited', message: 'Too many requests came from your network. Others who share it count too. Wait a minute, then try again.' });
    } catch (error) {
      // Fail open: a Valkey hiccup must not take the whole API down.
      logger.warn(`Rate limit check skipped: ${describeError(error)}`);
    }
  });
}
