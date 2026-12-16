import type { IncomingHttpHeaders } from 'node:http';
import type { FastifyReply, FastifyRequest } from 'fastify';

export function toHeaders(raw: IncomingHttpHeaders): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) for (const v of value) headers.append(name, v);
    else headers.set(name, value);
  }
  return headers;
}

/** Fastify has already parsed the body, so it is re-serialized for the Web Request the auth library expects. */
export function toWebRequest(req: FastifyRequest, baseUrl: string): Request {
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD' && req.body !== undefined && req.body !== null;
  return new Request(new URL(req.url, baseUrl), {
    method: req.method,
    headers: toHeaders(req.headers),
    body: hasBody ? JSON.stringify(req.body) : undefined,
  });
}

export async function sendWebResponse(reply: FastifyReply, response: Response): Promise<void> {
  reply.status(response.status);
  response.headers.forEach((value, name) => {
    if (name !== 'set-cookie') reply.header(name, value);
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) reply.header('set-cookie', cookies);
  await reply.send(response.body ? Buffer.from(await response.arrayBuffer()) : null);
}
