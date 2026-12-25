import type { WebhookMessage } from './generated.ts';

const PREFIX = 'whsec_';
const SIGNATURE_VERSION = 'v1';
/** An older message may be one that someone caught and sends again. */
const MAX_AGE_SECONDS = 300;

type HeadersLike = Headers | Record<string, string | string[] | undefined>;

/**
 * The message, once it is certain that Kataar sent it; throws otherwise. `body` is the text exactly as it arrived, before
 * any JSON parsing. The same message can arrive twice: remember its `id`.
 */
export const readWebhook = async (
  secret: string,
  headers: HeadersLike,
  body: string,
  now = new Date(),
): Promise<WebhookMessage> => {
  const id = readHeader(headers, 'webhook-id');
  const timestamp = readHeader(headers, 'webhook-timestamp');
  const signatures = readHeader(headers, 'webhook-signature');
  if (!id || !timestamp || !signatures) {
    throw new Error('The webhook headers are missing');
  }
  const ageSeconds = Math.abs(now.getTime() / 1000 - Number(timestamp));
  // `!(<=)` rather than `>`: a timestamp that is not a number is refused too
  if (!(ageSeconds <= MAX_AGE_SECONDS)) {
    throw new Error('This webhook is too old, or the clock here is wrong');
  }

  const key = await crypto.subtle.importKey(
    'raw',
    decodeBase64(secret.replace(PREFIX, '')),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const signed = new TextEncoder().encode(`${id}.${timestamp}.${body}`);
  for (const signature of signatures.split(' ')) {
    const [version, value = ''] = signature.split(',');
    if (
      version === SIGNATURE_VERSION &&
      (await crypto.subtle.verify('HMAC', key, decodeBase64(value), signed))
    ) {
      return JSON.parse(body) as WebhookMessage;
    }
  }
  throw new Error('This webhook was not signed with this secret');
};

const readHeader = (headers: HeadersLike, name: string): string | undefined =>
  headers instanceof Headers ? (headers.get(name) ?? undefined) : [headers[name]].flat()[0];

const decodeBase64 = (base64: string): Uint8Array<ArrayBuffer> => {
  try {
    return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  } catch {
    return new Uint8Array();
  }
};
