import { createPrivateKey, createPublicKey, type KeyObject, sign, verify } from 'node:crypto';
import { TICKET_CODE_SECONDS, type TicketCode } from '@kataar/shared';
import {
  TICKET_CODE_REFUSAL,
  type TicketCodeRefusal,
} from '@/modules/tickets/constants/ticket-code.js';

/** Steps a scanner's clock may be off, or a code may age between the phone and the gate. */
const TOLERATED_STEPS = 1;

// What a QR holds: version (1 byte), ticket id (16), event id (16), step number (4), Ed25519 signature (64), as
// base64url. Scanners check it with the public key alone, so entry works with the network down.
const VERSION = 1;
const PAYLOAD_BYTES = 37;
const CODE_BYTES = PAYLOAD_BYTES + 64;
/** DER header that turns a raw 32-byte Ed25519 seed into a PKCS#8 key (RFC 8410). */
const PKCS8_ED25519_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');

export class InvalidTicketCodeError extends Error {
  constructor(readonly reason: TicketCodeRefusal) {
    super(`Ticket code refused: ${reason}`);
    this.name = 'InvalidTicketCodeError';
  }
}

/** `seed` is 32 random bytes in base64url (TICKET_SIGNING_KEY). */
export const ticketKeyPair = (seed: string): { privateKey: KeyObject; publicKey: KeyObject } => {
  const privateKey = createPrivateKey({
    key: Buffer.concat([PKCS8_ED25519_PREFIX, Buffer.from(seed, 'base64url')]),
    format: 'der',
    type: 'pkcs8',
  });
  return { privateKey, publicKey: createPublicKey(privateKey) };
};

/** The code for now and the `count - 1` after it, so a phone that loses signal in the queue still has a valid one. */
export const signTicketCodes = (
  privateKey: KeyObject,
  ticket: { ticketId: string; eventId: string },
  now: Date,
  count: number,
): TicketCode[] => {
  const firstStep = stepAt(now);
  return Array.from({ length: count }, (_, index) => {
    const step = firstStep + index;
    const payload = Buffer.alloc(PAYLOAD_BYTES);
    payload.writeUInt8(VERSION, 0);
    uuidBytes(ticket.ticketId).copy(payload, 1);
    uuidBytes(ticket.eventId).copy(payload, 17);
    payload.writeUInt32BE(step, 33);
    return {
      code: Buffer.concat([payload, sign(null, payload, privateKey)]).toString('base64url'),
      validFrom: new Date(step * TICKET_CODE_SECONDS * 1000),
      validUntil: new Date((step + 1) * TICKET_CODE_SECONDS * 1000),
    };
  });
};

/** The ticket id in a genuine, current code for this event. Whether that ticket was cancelled or used is the caller's check. */
export const verifyTicketCode = (
  publicKey: KeyObject,
  code: string,
  eventId: string,
  now: Date,
): string => {
  const bytes = Buffer.from(code, 'base64url');
  const payload = bytes.subarray(0, PAYLOAD_BYTES);
  const genuine =
    bytes.length === CODE_BYTES &&
    payload.readUInt8(0) === VERSION &&
    verify(null, payload, publicKey, bytes.subarray(PAYLOAD_BYTES));
  if (!genuine) {
    throw new InvalidTicketCodeError(TICKET_CODE_REFUSAL.FORGED);
  }
  if (!payload.subarray(17, 33).equals(uuidBytes(eventId))) {
    throw new InvalidTicketCodeError(TICKET_CODE_REFUSAL.WRONG_EVENT);
  }
  if (Math.abs(stepAt(now) - payload.readUInt32BE(33)) > TOLERATED_STEPS) {
    throw new InvalidTicketCodeError(TICKET_CODE_REFUSAL.STALE);
  }
  return uuidText(payload.subarray(1, 17));
};

const stepAt = (time: Date) => Math.floor(time.getTime() / 1000 / TICKET_CODE_SECONDS);

const uuidBytes = (uuid: string) => Buffer.from(uuid.replaceAll('-', ''), 'hex');

const uuidText = (bytes: Buffer) =>
  bytes.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
