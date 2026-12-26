import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  clearPendingAction,
  savePendingAction,
  takePendingAction,
} from '@/common/helpers/after-sign-in';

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
  savePendingAction('wish', { id: 'e1' });
  expect(takePendingAction('wish')).toEqual({ id: 'e1' });
  expect(takePendingAction('wish')).toBeNull();
});

it('forgets it for whoever signs in much later, for something else', () => {
  savePendingAction('wish', { id: 'e1' }, 0);
  expect(takePendingAction('wish', undefined, 16 * MINUTE)).toBeNull();
  expect(takePendingAction('wish', undefined, MINUTE)).toBeNull();
});

it('leaves what is for another page where it is, for as long as it is good for', () => {
  savePendingAction('picked', { eventId: 'e2' }, 0);
  const isOf =
    (id: string) =>
    ({ eventId }: { eventId: string }) =>
      eventId === id;
  expect(takePendingAction('picked', isOf('e1'), MINUTE)).toBeNull();
  expect(takePendingAction('picked', isOf('e2'), MINUTE)).toEqual({ eventId: 'e2' });
  savePendingAction('picked', { eventId: 'e2' }, 0);
  expect(takePendingAction('picked', isOf('e1'), 16 * MINUTE)).toBeNull();
  expect(sessionStorage.getItem('kataar:picked')).toBeNull();
});

it('is forgotten when they went back without signing in', () => {
  savePendingAction('wish', { id: 'e1' });
  clearPendingAction('wish');
  expect(takePendingAction('wish')).toBeNull();
});

it('takes anything it cannot read for nothing', () => {
  sessionStorage.setItem('kataar:wish', '{"at":');
  expect(takePendingAction('wish')).toBeNull();
  sessionStorage.setItem('kataar:wish', 'null');
  expect(takePendingAction('wish')).toBeNull();
});
