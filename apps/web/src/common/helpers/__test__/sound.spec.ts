import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearPersonalStorage } from '@/common/helpers/personal-storage';
import { subscribeToSound, playSound, setSound, soundIsOn } from '@/common/helpers/sound';

const vibrate = vi.fn<(pattern: number[]) => boolean>();
let round = 0;
let finger = false;
let still = false;
let quiet = false;
const page = { hidden: false, querySelector: () => (quiet ? {} : null) };
const activation = { hasBeenActive: true };

type Kept = Record<string, string>;
/** What it holds are its own keys, as in a browser. */
const storage = () =>
  Object.create({
    getItem(this: Kept, key: string) {
      return this[key] ?? null;
    },
    setItem(this: Kept, key: string, value: string) {
      this[key] = value;
    },
    removeItem(this: Kept, key: string) {
      delete this[key];
    },
  }) as Storage;
const blocked = {
  getItem: () => {
    throw new Error('Storage is switched off');
  },
  setItem: () => {
    throw new Error('Storage is switched off');
  },
};

beforeEach(() => {
  vi.useFakeTimers();
  // Later than the last test, so that no pause of its sounds is left. The clock of `performance` starts at nothing each time
  vi.advanceTimersByTime((round += 60_000));
  [finger, still, quiet, page.hidden, activation.hasBeenActive] = [
    false,
    false,
    false,
    false,
    true,
  ];
  vibrate.mockClear();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('StorageEvent', class extends Event {});
  vi.stubGlobal('document', page);
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal('sessionStorage', storage());
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('coarse') ? finger : still,
  }));
  vi.stubGlobal('navigator', { userActivation: activation, vibrate });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the switch', () => {
  it('starts on with a mouse, and off on a phone, which may click although it is set to silent', () => {
    expect(soundIsOn()).toBe(true);
    finger = true;
    expect(soundIsOn()).toBe(false);
  });

  it('is remembered by the device, whoever signs out on it', () => {
    setSound(false);
    clearPersonalStorage();
    expect(soundIsOn()).toBe(false);
  });

  it.each([
    ['nothing can be stored', blocked],
    ['the storage is full', { ...blocked, getItem: () => null }],
  ])('works for this visit where %s', (_, broken) => {
    vi.stubGlobal('localStorage', broken);
    setSound(false);
    expect(soundIsOn()).toBe(false);
    vi.stubGlobal('localStorage', storage());
    setSound(false);
    localStorage.setItem('kataar-sound', 'on'); // in another tab
    expect(soundIsOn()).toBe(true);
  });

  it('tells who shows it', () => {
    const tell = vi.fn<() => void>();
    const stop = subscribeToSound(tell);
    setSound(false);
    expect(tell).toHaveBeenCalledOnce();
    stop();
    setSound(false);
    expect(tell).toHaveBeenCalledOnce();
  });
});

describe('a sound', () => {
  // What a phone feels follows the same rules, and can be seen here
  beforeEach(() => setSound(false));

  it('comes with a buzz, also when sounds are off', () => {
    playSound('seat');
    expect(vibrate).toHaveBeenCalledExactlyOnceWith([10]);
  });

  it.each([
    ['a hidden tab', () => (page.hidden = true)],
    ['a page that shows an entry code or a payment window', () => (quiet = true)],
    ['a page that has not been touched yet', () => (activation.hasBeenActive = false)],
    ['someone who wants less motion', () => (still = true)],
  ])('stays away from %s', (_, change) => {
    change();
    playSound('seat');
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('does not nag at the ticket limit', () => {
    playSound('limit');
    vi.advanceTimersByTime(1_000);
    playSound('limit');
    expect(vibrate).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1_500);
    playSound('limit');
    expect(vibrate).toHaveBeenCalledTimes(2);
  });
});
