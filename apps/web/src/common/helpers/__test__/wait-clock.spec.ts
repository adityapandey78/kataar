import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { beginWait, endWait, waitSoFar } from '@/common/helpers/wait-clock';

beforeEach(() => void vi.useFakeTimers({ toFake: ['performance'] }));
afterEach(() => {
  endWait();
  vi.useRealTimers();
});

it('starts at nothing when nobody has waited', () => {
  expect(waitSoFar()).toEqual({ waited: 0, withLoader: false });
});

it('counts from the press, also for the page that comes next', () => {
  beginWait();
  vi.advanceTimersByTime(700);
  expect(waitSoFar()).toEqual({ waited: 700, withLoader: false });
});

it('goes on where the wait before it was, and remembers that its loader was seen', () => {
  beginWait(500, true);
  vi.advanceTimersByTime(300);
  expect(waitSoFar()).toEqual({ waited: 800, withLoader: true });
});

it('forgets a wait that is over', () => {
  beginWait(500, true);
  endWait();
  expect(waitSoFar()).toEqual({ waited: 0, withLoader: false });
});
