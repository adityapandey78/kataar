import { describe, expect, it } from 'vitest';
import { domainErrorResponse } from '@/common/errors/domain-error.filter.js';
import { ConflictError, DomainError, UnavailableError } from '@/common/errors/domain-error.js';

describe('domainErrorResponse', () => {
  it('answers a broken rule with 422 and its code', () => {
    expect(
      domainErrorResponse(new DomainError('hold.empty', 'A hold needs at least one ticket')),
    ).toEqual({
      status: 422,
      body: { statusCode: 422, code: 'hold.empty', message: 'A hold needs at least one ticket' },
    });
  });

  it('answers a state conflict with 409 and keeps its details', () => {
    expect(
      domainErrorResponse(
        new ConflictError('hold.seats_unavailable', 'Seats taken', { seatIds: ['s1'] }),
      ),
    ).toEqual({
      status: 409,
      body: {
        statusCode: 409,
        code: 'hold.seats_unavailable',
        message: 'Seats taken',
        details: { seatIds: ['s1'] },
      },
    });
  });

  it('answers with 503 when there are too many people, with a code, or the web app would hide the words', () => {
    expect(
      domainErrorResponse(new UnavailableError('busy.too_many', 'Try again in a few seconds.')),
    ).toEqual({
      status: 503,
      body: { statusCode: 503, code: 'busy.too_many', message: 'Try again in a few seconds.' },
    });
  });
});
