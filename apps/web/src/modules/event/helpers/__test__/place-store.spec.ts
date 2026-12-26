import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  removeStoredPlace,
  storePlace,
  readStoredPlace,
} from '@/modules/event/helpers/place-store';

const place = { place: 'signed', number: 7, draw: 'first' };
const refuse = () => {
  throw new Error('Storage is switched off');
};

describe('a place kept on this device', () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    });
  });
  afterEach(() => void vi.unstubAllGlobals());

  it('is there again for whoever took it, for that event', () => {
    storePlace('gig', 'asha@example.test', place);
    expect(readStoredPlace('gig', 'asha@example.test')).toEqual(place);
    expect(readStoredPlace('other', 'asha@example.test')).toBeNull();
    removeStoredPlace('gig');
    expect(readStoredPlace('gig', 'asha@example.test')).toBeNull();
  });

  it('is not for the next person who uses the device', () => {
    storePlace('gig', 'asha@example.test', place);
    expect(readStoredPlace('gig', 'meera@example.test')).toBeNull();
  });

  it('is none when the browser keeps nothing', () => {
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
    storePlace('gig', 'asha@example.test', place);
    expect(readStoredPlace('gig', 'asha@example.test')).toBeNull();
    removeStoredPlace('gig');
  });
});
