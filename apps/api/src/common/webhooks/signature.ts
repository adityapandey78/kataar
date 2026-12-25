import { createHmac } from 'node:crypto';
import { getUnixTime } from 'date-fns';

const PREFIX = 'whsec_';

/** The signing secret of one address. Computed from the server's key, so a copy of the database holds none. */
export const signingSecret = (serverKey: string, endpointId: string): string =>
  PREFIX +
  createHmac('sha256', Buffer.from(serverKey, 'base64url'))
    .update(`webhook:${endpointId}`)
    .digest('base64');

/** The headers of standardwebhooks.com, which has ready-made checks in most languages. */
export const signedHeaders = (
  secret: string,
  id: string,
  body: string,
  now: Date,
): Record<string, string> => {
  const timestamp = String(getUnixTime(now));
  const signature = createHmac('sha256', Buffer.from(secret.slice(PREFIX.length), 'base64'))
    .update(`${id}.${timestamp}.${body}`)
    .digest('base64');
  return {
    'webhook-id': id,
    'webhook-timestamp': timestamp,
    'webhook-signature': `v1,${signature}`,
  };
};
