import { describe, expect, it } from 'vitest';
import { mayLeave } from '../payouts.ts';

describe('mayLeave', () => {
  it.each([
    ['of an event that sells', false, 50_000, true],
    ['of an event that Kataar checks', true, 50_000, false],
    ['that its refunds took back, also while Kataar checks it', true, -50_000, true],
  ] as const)('money %s', (_, stopped, amountMinor, expected) => {
    expect(mayLeave(stopped, amountMinor)).toBe(expected);
  });
});
