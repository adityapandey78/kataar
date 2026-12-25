import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { forgetAfter, keepForAfter, takeAfter } from '@/common/helpers/after-sign-in';

const MINUTE = 60_000;

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
    removeItem: (key: string) => kept.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

it('hands back what somebody was doing, once', () => {
  keepForAfter('wish', { id: 'e1' });
  expect(takeAfter('wish')).toEqual({ id: 'e1' });
  expect(takeAfter('wish')).toBeNull();
});

it('forgets it for whoever signs in much later, for something else', () => {
  keepForAfter('wish', { id: 'e1' }, 0);
  expect(takeAfter('wish', undefined, 16 * MINUTE)).toBeNull();
  expect(takeAfter('wish', undefined, MINUTE)).toBeNull();
});

it('leaves what is for another page where it is, for as long as it is good for', () => {
  keepForAfter('picked', { eventId: 'e2' }, 0);
  const isOf =
    (id: string) =>
    ({ eventId }: { eventId: string }) =>
      eventId === id;
  expect(takeAfter('picked', isOf('e1'), MINUTE)).toBeNull();
  expect(takeAfter('picked', isOf('e2'), MINUTE)).toEqual({ eventId: 'e2' });
  keepForAfter('picked', { eventId: 'e2' }, 0);
  expect(takeAfter('picked', isOf('e1'), 16 * MINUTE)).toBeNull();
  expect(sessionStorage.getItem('kataar:picked')).toBeNull();
});

it('is forgotten when they went back without signing in', () => {
  keepForAfter('wish', { id: 'e1' });
  forgetAfter('wish');
  expect(takeAfter('wish')).toBeNull();
});

it('takes anything it cannot read for nothing', () => {
  sessionStorage.setItem('kataar:wish', '{"at":');
  expect(takeAfter('wish')).toBeNull();
  sessionStorage.setItem('kataar:wish', 'null');
  expect(takeAfter('wish')).toBeNull();
});
