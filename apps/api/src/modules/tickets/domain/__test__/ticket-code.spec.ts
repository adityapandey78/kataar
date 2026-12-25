import { randomBytes, randomUUID } from 'node:crypto';
import { assert, integer, nat, property, string } from 'fast-check';
import { describe, expect, it } from 'vitest';
import { TICKET_CODE_SECONDS } from '@kataar/shared';
import {
  InvalidTicketCodeError,
  signTicketCodes,
  ticketKeyPair,
  verifyTicketCode,
} from '@/modules/tickets/domain/ticket-code.js';

const seed = () => randomBytes(32).toString('base64url');
const keys = ticketKeyPair(seed());
const ticket = { ticketId: randomUUID(), eventId: randomUUID() };
const NOW = new Date('2030-01-15T14:30:10.000Z');
const later = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);
const codeAt = (now: Date) => signTicketCodes(keys.privateKey, ticket, now, 1)[0]?.code ?? '';
const refusal = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    if (error instanceof InvalidTicketCodeError) {
      return error.reason;
    }
    throw error;
  }
  return 'accepted';
};

describe('ticket codes', () => {
  it('a scanner with only the public key reads back the ticket', () => {
    expect(verifyTicketCode(keys.publicKey, codeAt(NOW), ticket.eventId, NOW)).toBe(
      ticket.ticketId,
    );
  });

  it('gives consecutive codes that leave no gap, so a phone losing signal still has the next ones', () => {
    const codes = signTicketCodes(keys.privateKey, ticket, NOW, 10);

    expect(new Set(codes.map((entry) => entry.code)).size).toBe(10);
    expect(codes[0]?.validFrom.getTime()).toBeLessThanOrEqual(NOW.getTime());
    expect(codes.slice(1).map((entry) => entry.validFrom)).toEqual(
      codes.slice(0, -1).map((entry) => entry.validUntil),
    );
    for (const entry of codes) {
      expect(entry.validUntil.getTime() - entry.validFrom.getTime()).toBe(
        TICKET_CODE_SECONDS * 1000,
      );
      expect(verifyTicketCode(keys.publicKey, entry.code, ticket.eventId, entry.validFrom)).toBe(
        ticket.ticketId,
      );
    }
  });

  it('a screenshot stops working within two steps', () => {
    expect(
      refusal(() =>
        verifyTicketCode(
          keys.publicKey,
          codeAt(NOW),
          ticket.eventId,
          later(2 * TICKET_CODE_SECONDS),
        ),
      ),
    ).toBe('stale');
  });

  it('tolerates a scanner clock one step off either way', () => {
    for (const drift of [-TICKET_CODE_SECONDS, TICKET_CODE_SECONDS]) {
      expect(
        refusal(() => verifyTicketCode(keys.publicKey, codeAt(NOW), ticket.eventId, later(drift))),
      ).toBe('accepted');
    }
  });

  it('refuses a code from far in the future', () => {
    expect(
      refusal(() => verifyTicketCode(keys.publicKey, codeAt(later(600)), ticket.eventId, NOW)),
    ).toBe('stale');
  });

  it('refuses a ticket for another event', () => {
    expect(refusal(() => verifyTicketCode(keys.publicKey, codeAt(NOW), randomUUID(), NOW))).toBe(
      'wrong_event',
    );
  });

  it('refuses a code signed by anyone else', () => {
    expect(
      refusal(() =>
        verifyTicketCode(ticketKeyPair(seed()).publicKey, codeAt(NOW), ticket.eventId, NOW),
      ),
    ).toBe('forged');
  });

  it('refuses a code with any single byte changed', () => {
    const bytes = Buffer.from(codeAt(NOW), 'base64url');
    assert(
      property(nat(bytes.length - 1), integer({ min: 1, max: 255 }), (at, flip) => {
        const tampered = Buffer.from(bytes);
        tampered[at] = (tampered[at] ?? 0) ^ flip;
        expect(
          refusal(() =>
            verifyTicketCode(keys.publicKey, tampered.toString('base64url'), ticket.eventId, NOW),
          ),
        ).not.toBe('accepted');
      }),
    );
  });

  it('refuses any other text without crashing', () => {
    assert(
      property(string(), (text) => {
        expect(refusal(() => verifyTicketCode(keys.publicKey, text, ticket.eventId, NOW))).toBe(
          'forged',
        );
      }),
    );
  });
});
