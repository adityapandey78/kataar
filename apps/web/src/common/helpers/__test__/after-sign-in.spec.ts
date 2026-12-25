import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { keepForAfter, takeAfter } from '@/common/helpers/after-sign-in';

const MINUTE = 60_000;

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value), removeItem: (key: string) => kept.delete(key) });
});
afterEach(() => vi.unstubAllGlobals());

it('hands back what somebody was doing, once', () => {
  keepForAfter('wish', { id: 'e1' });
  expect(takeAfter('wish')).toEqual({ id: 'e1' });
  expect(takeAfter('wish')).toBeNull();
});

it('forgets it for whoever signs in much later, for something else', () => {
  keepForAfter('wish', { id: 'e1' }, 0);
  expect(takeAfter('wish', 16 * MINUTE)).toBeNull();
  expect(takeAfter('wish', MINUTE)).toBeNull();
});

it('takes anything it cannot read for nothing', () => {
  sessionStorage.setItem('kataar:wish', '{"at":');
  expect(takeAfter('wish')).toBeNull();
  sessionStorage.setItem('kataar:wish', 'null');
  expect(takeAfter('wish')).toBeNull();
});
