import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { startWait, endWait, waitSoFar } from '@/common/helpers/wait-clock';

beforeEach(() => void vi.useFakeTimers({ toFake: ['performance'] }));
afterEach(() => {
  endWait();
  vi.useRealTimers();
});

it('starts at nothing when nobody has waited', () => {
  expect(waitSoFar()).toEqual({ waitedMs: 0, withLoader: false });
});

it('counts from the press, also for the page that comes next', () => {
  startWait();
  vi.advanceTimersByTime(700);
  expect(waitSoFar()).toEqual({ waitedMs: 700, withLoader: false });
});

it('goes on where the wait before it was, and remembers that its loader was seen', () => {
  startWait(500, true);
  vi.advanceTimersByTime(300);
  expect(waitSoFar()).toEqual({ waitedMs: 800, withLoader: true });
});

it('forgets a wait that is over', () => {
  startWait(500, true);
  endWait();
  expect(waitSoFar()).toEqual({ waitedMs: 0, withLoader: false });
});
