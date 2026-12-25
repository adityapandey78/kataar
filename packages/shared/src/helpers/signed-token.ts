import type { TokenPurpose } from '../constants/waiting-room.ts';
import type { TokenPayload, HmacKey } from '../types/helpers.ts';

const MAX_LENGTH = 1024;
const ALGORITHM = { name: 'HMAC', hash: 'SHA-256' };
const encoder = new TextEncoder();

export const importTokenKey = (secret: string): Promise<HmacKey> =>
  crypto.subtle.importKey('raw', encoder.encode(secret), ALGORITHM, false, ['sign', 'verify']);

export const signToken = async (key: HmacKey, note: TokenPayload): Promise<string> => {
  const body = encoder.encode(JSON.stringify(note));
  return `${toBase64Url(body)}.${toBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, body)))}`;
};

/** What it says, or null when it is not ours, not for this purpose or over. */
export const verifyToken = async (
  key: HmacKey,
  purpose: TokenPurpose,
  text: string,
  now: Date,
): Promise<TokenPayload | null> => {
  const [body, signature, ...rest] =
    text.length > MAX_LENGTH ? [] : text.split('.').map(fromBase64Url);
  if (
    !body ||
    !signature ||
    rest.length > 0 ||
    !(await crypto.subtle.verify('HMAC', key, signature, body))
  ) {
    return null;
  }
  // Only we could have signed it, so it is what `signToken` was given
  const note = JSON.parse(new TextDecoder().decode(body)) as TokenPayload;
  return note.purpose === purpose && now.getTime() < note.until ? note : null;
};

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> | null => {
  if (!/^[\w-]+$/.test(text)) {
    return null;
  }
  try {
    return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (character) =>
      character.charCodeAt(0),
    );
  } catch {
    return null; // a length base64 cannot have
  }
};
