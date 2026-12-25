import type { FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';
import { CLIENT_IP_HEADER, toWebRequest } from '@/modules/auth/helpers/fastify-bridge.js';

const fastifyRequest = (ip: string, headers: Record<string, string> = {}) =>
  ({
    method: 'POST',
    url: '/v1/auth/sign-in/email',
    ip,
    headers,
    body: { email: 'a@b.c' },
  }) as unknown as FastifyRequest;

describe('toWebRequest', () => {
  it("tells the auth library the client's address, as Fastify resolved it", () => {
    const request = toWebRequest(fastifyRequest('203.0.113.7'), 'http://api.test');

    expect(request.headers.get(CLIENT_IP_HEADER)).toBe('203.0.113.7');
  });

  it('overwrites a client-sent copy of that header, so nobody can pick their own rate-limit bucket', () => {
    const request = toWebRequest(
      fastifyRequest('203.0.113.7', { [CLIENT_IP_HEADER]: '198.51.100.1' }),
      'http://api.test',
    );

    expect(request.headers.get(CLIENT_IP_HEADER)).toBe('203.0.113.7');
  });
});
