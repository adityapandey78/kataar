import { describe, expect, it } from 'vitest';
import { planNextCall } from '../calling.ts';
import type { QueueState } from '../types/gate.ts';

const queue: QueueState = {
  waiting: 10_000,
  inside: 0,
  calledNotYetHere: 0,
  placesLeft: 50_000,
  rate: 40,
  slowestHoldMs: 5,
};

describe('how many are called next', () => {
  it('calls as many as the rate allows, and tries a little more after that', () => {
    expect(planNextCall(queue)).toEqual({ call: 40, rate: 50 });
  });

  it('calls half as many when holds are slow, down to one', () => {
    expect(planNextCall({ ...queue, slowestHoldMs: 51 })).toEqual({ call: 20, rate: 20 });
    expect(planNextCall({ ...queue, slowestHoldMs: 51, rate: 1 })).toEqual({ call: 1, rate: 1 });
  });

  it('calls nobody when no API says how it is doing', () => {
    expect(planNextCall({ ...queue, slowestHoldMs: null })).toEqual({ call: 0, rate: 40 });
  });

  it.each([
    ['who is inside', { inside: 19_995 }],
    ['who was called and is on the way', { calledNotYetHere: 19_995 }],
    ['both', { inside: 10_000, calledNotYetHere: 9_995 }],
    ['how many places are left', { placesLeft: 5 }],
  ])('leaves room for %s', (_, change) => {
    expect(planNextCall({ ...queue, ...change }).call).toBe(5);
    expect(planNextCall({ ...queue, ...change, slowestHoldMs: 51 }).call).toBe(5);
  });

  it('calls nobody into an event that is sold out, or more than there are', () => {
    expect(planNextCall({ ...queue, placesLeft: 0 }).call).toBe(0);
    expect(planNextCall({ ...queue, inside: 30_000 }).call).toBe(0);
    expect(planNextCall({ ...queue, waiting: 3 }).call).toBe(3);
  });

  it('does not raise a rate that is not what holds people back', () => {
    expect(planNextCall({ ...queue, waiting: 3 }).rate).toBe(40);
    expect(planNextCall({ ...queue, placesLeft: 5 }).rate).toBe(40);
  });
});
