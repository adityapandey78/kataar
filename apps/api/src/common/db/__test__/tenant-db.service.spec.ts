import { describe, expect, it } from 'vitest';
import { isLostRace } from '@/common/db/tenant-db.service.js';

const pgError = (code: string) => Object.assign(new Error('pg'), { code });

describe('isLostRace', () => {
  it.each(['40P01', '40001', '55P03'])('treats Postgres code %s as a lost race', (code) => {
    expect(isLostRace(pgError(code))).toBe(true);
  });

  it('finds the Postgres error inside the query wrapper the ORM throws', () => {
    expect(isLostRace(new Error('Failed query', { cause: pgError('40P01') }))).toBe(true);
  });

  it.each([
    ['a unique violation', pgError('23505')],
    ['a plain error', new Error('boom')],
    ['a non-error value', 'boom'],
  ])('does not retry %s', (_case, error) => {
    expect(isLostRace(error)).toBe(false);
  });
});
