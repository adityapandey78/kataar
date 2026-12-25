import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  allToasts,
  bringBack,
  dismiss,
  forgetToasts,
  handOver,
  putAway,
  secondsFor,
  takeHandedOver,
  toast,
  toastFailed,
  undo,
  withdraw,
} from '@/common/helpers/toast';

const words = () => allToasts().map((one) => one.words);

afterEach(() => {
  forgetToasts();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('how long a toast stays', () => {
  it.each([
    ['Saved: your name', undefined, 6],
    ['Passkey added. Next time, sign in without a code.', undefined, 8],
    ['one two three four five six seven eight nine ten eleven twelve thirteen', undefined, 10],
    ['Role changed to Finance: Farah Khan', { words: 'Undo', go: '/' }, 10],
  ])('%s', (said, way, seconds) =>
    expect(secondsFor({ tone: 'done', words: said, way })).toBe(seconds),
  );

  it('is longer for what failed', () =>
    expect(secondsFor({ tone: 'failed', words: 'Not saved' })).toBe(15));
});

describe('toasts', () => {
  it('shows the answer to the last press, and keeps what failed behind it', () => {
    toastFailed('Not saved: your name');
    toast('Saved: your preferences');
    toast('Invited: asha@example.test');
    expect(words()).toEqual(['Invited: asha@example.test', 'Not saved: your name']);
  });

  it('takes back what is no longer true, and nothing else', () => {
    const about = {};
    toastFailed('No payment has reached us', { about });
    toastFailed('Not saved: your name');
    withdraw(about);
    expect(words()).toEqual(['Not saved: your name']);
  });

  it('puts what failed away and brings it back with its full time', () => {
    toastFailed('Not saved: your name');
    const [failed] = allToasts();
    putAway(failed!);
    expect(allToasts()[0]).toMatchObject({ away: true });
    bringBack();
    expect(allToasts()[0]).toMatchObject({ away: false, turn: failed!.turn + 1 });
  });

  it('says how undoing goes on the same slip, which its old clock can no longer close', async () => {
    toast('Role changed to Admin: Farah Khan', {
      way: undo({
        meanwhile: 'Changing it back',
        run: () => Promise.reject(new Error('gone')),
        refused: () => ({ words: 'Not undone' }),
      }),
    });
    const [before] = allToasts();
    (before!.way!.go as (slip: typeof before) => void)(before);
    expect(allToasts()[0]).toMatchObject({
      id: before!.id,
      tone: 'busy',
      words: 'Changing it back',
    });
    dismiss(before!);
    await vi.waitFor(() =>
      expect(allToasts()[0]).toMatchObject({ id: before!.id, tone: 'failed', words: 'Not undone' }),
    );
  });
});

describe('a page that is loaded afresh', () => {
  const kept = () => {
    const store = new Map<string, string>();
    return {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    };
  };

  it('goes on with what was said just before, once', () => {
    vi.stubGlobal('sessionStorage', kept());
    toast('You are signed out', { mark: 'farewell' });
    handOver();
    forgetInMemory();
    takeHandedOver();
    expect(allToasts()).toMatchObject([{ words: 'You are signed out', mark: 'farewell' }]);
    forgetInMemory();
    takeHandedOver();
    expect(allToasts()).toEqual([]);
  });

  it('goes along when they are sent on at once, and not to every page after it', () => {
    vi.useFakeTimers();
    vi.stubGlobal('sessionStorage', kept());
    toast('You are logged in');
    for (const there of [1, 1, 0]) {
      handOver();
      forgetInMemory();
      vi.advanceTimersByTime(4_000);
      takeHandedOver();
      expect(allToasts()).toHaveLength(there);
    }
  });

  it('leaves behind what has something to press, which would not work there', () => {
    vi.stubGlobal('sessionStorage', kept());
    toast('Role changed to Finance: Farah Khan', {
      spoken: 'Undo is at the top of the page.',
      way: { words: 'Undo', go: () => {} },
    });
    handOver();
    forgetInMemory();
    takeHandedOver();
    expect(allToasts()).toEqual([]);
  });

  it('says nothing that is old by then', () => {
    vi.useFakeTimers();
    vi.stubGlobal('sessionStorage', kept());
    toast('You are signed out');
    handOver();
    forgetInMemory();
    vi.advanceTimersByTime(11_000);
    takeHandedOver();
    expect(allToasts()).toEqual([]);
  });

  const forgetInMemory = () => {
    for (const one of allToasts()) {
      dismiss(one);
    }
  };
});
