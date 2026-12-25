import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { HTTP_METHOD } from '@kataar/shared';

/**
 * The only header the auth library reads the client address from (for its sign-in rate limits). The bridge always
 * overwrites it with Fastify's request.ip, so a client can never pick its own bucket the way X-Forwarded-For allows.
 */
export const CLIENT_IP_HEADER = 'x-kataar-client-ip';

const BODILESS_METHODS: ReadonlySet<string> = new Set([HTTP_METHOD.GET, 'HEAD']);
const SET_COOKIE = 'set-cookie';

/** Fastify has already parsed the body, so it is re-serialized for the Web Request the auth library expects. */
export const toWebRequest = (req: FastifyRequest, baseUrl: string): Request => {
  const hasBody = !BODILESS_METHODS.has(req.method) && req.body !== undefined && req.body !== null;
  const headers = fromNodeHeaders(req.headers);
  headers.set(CLIENT_IP_HEADER, req.ip);
  return new Request(new URL(req.url, baseUrl), {
    method: req.method,
    headers,
    body: hasBody ? JSON.stringify(req.body) : undefined,
  });
};

export const sendWebResponse = async (reply: FastifyReply, response: Response): Promise<void> => {
  reply.status(response.status);
  response.headers.forEach((value, name) => {
    if (name !== SET_COOKIE) {
      reply.header(name, value);
    }
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) {
    reply.header('set-cookie', cookies);
  }
  await reply.send(response.body ? Buffer.from(await response.arrayBuffer()) : null);
};
