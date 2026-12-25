import type { NotePurpose } from '../constants/waiting-room.ts';

// Written with the web's own crypto, which Node, browsers and edge workers all have.

export interface Note {
  purpose: NotePurpose;
  eventId: string;
  buyerId: string;
  /** Order of arrival, in a place. */
  number: number | null;
  /** In milliseconds since 1970. */
  until: number;
}

const MAX_LENGTH = 1024;
const ALGORITHM = { name: 'HMAC', hash: 'SHA-256' };
const encoder = new TextEncoder();

export type NoteKey = Awaited<ReturnType<typeof crypto.subtle.importKey>>;
export const noteKey = (secret: string): Promise<NoteKey> =>
  crypto.subtle.importKey('raw', encoder.encode(secret), ALGORITHM, false, ['sign', 'verify']);

export const signNote = async (key: NoteKey, note: Note): Promise<string> => {
  const body = encoder.encode(JSON.stringify(note));
  return `${toText(body)}.${toText(new Uint8Array(await crypto.subtle.sign('HMAC', key, body)))}`;
};

/** The note, or null when it is not ours, not for this purpose or over. */
export const readNote = async (
  key: NoteKey,
  purpose: NotePurpose,
  text: string,
  now: Date,
): Promise<Note | null> => {
  const [body, signature, ...rest] = text.length > MAX_LENGTH ? [] : text.split('.').map(toBytes);
  if (
    !body ||
    !signature ||
    rest.length > 0 ||
    !(await crypto.subtle.verify('HMAC', key, signature, body))
  ) {
    return null;
  }
  // Only we could have signed it, so it is what signNote was given
  const note = JSON.parse(new TextDecoder().decode(body)) as Note;
  return note.purpose === purpose && now.getTime() < note.until ? note : null;
};

const toText = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

const toBytes = (text: string): Uint8Array<ArrayBuffer> | null => {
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
