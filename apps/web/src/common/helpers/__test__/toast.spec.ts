import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getToasts,
  restoreToasts,
  dismissToast,
  forgetToasts,
  saveToastForNextPage,
  collapseToast,
  toastDurationSeconds,
  restoreSavedToast,
  toast,
  toastFailed,
  undoAction,
  dismissToastsFor,
} from '@/common/helpers/toast';

const words = () => getToasts().map((one) => one.text);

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
    ['Role changed to Finance: Farah Khan', { label: 'Undo', target: '/' }, 10],
  ])('%s', (said, action, seconds) =>
    expect(toastDurationSeconds({ tone: 'done', text: said, action })).toBe(seconds),
  );

  it('is longer for what failed', () =>
    expect(toastDurationSeconds({ tone: 'failed', text: 'Not saved' })).toBe(15));
});

describe('toasts', () => {
  it('shows the answer to the last press, and keeps what failed behind it', () => {
    toastFailed('Not saved: your name');
    toast('Saved: your preferences');
    toast('Invited: asha@example.test');
    expect(words()).toEqual(['Invited: asha@example.test', 'Not saved: your name']);
  });

  it('takes back what is no longer true, and nothing else', () => {
    const operation = {};
    toastFailed('No payment has reached us', { operation });
    toastFailed('Not saved: your name');
    dismissToastsFor(operation);
    expect(words()).toEqual(['Not saved: your name']);
  });

  it('puts what failed away and brings it back with its full time', () => {
    toastFailed('Not saved: your name');
    const [failed] = getToasts();
    collapseToast(failed!);
    expect(getToasts()[0]).toMatchObject({ isCollapsed: true });
    restoreToasts();
    expect(getToasts()[0]).toMatchObject({ isCollapsed: false, revision: failed!.revision + 1 });
  });

  it('says how undoing goes on the same slip, which its old clock can no longer close', async () => {
    toast('Role changed to Admin: Farah Khan', {
      action: undoAction({
        progressText: 'Changing it back',
        undo: () => Promise.reject(new Error('gone')),
        failure: () => ({ text: 'Not undone' }),
      }),
    });
    const [before] = getToasts();
    (before!.action!.target as (slip: typeof before) => void)(before);
    expect(getToasts()[0]).toMatchObject({
      id: before!.id,
      tone: 'busy',
      text: 'Changing it back',
    });
    dismissToast(before!);
    await vi.waitFor(() =>
      expect(getToasts()[0]).toMatchObject({ id: before!.id, tone: 'failed', text: 'Not undone' }),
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
    toast('You are signed out', { icon: 'farewell' });
    saveToastForNextPage();
    forgetInMemory();
    restoreSavedToast();
    expect(getToasts()).toMatchObject([{ text: 'You are signed out', icon: 'farewell' }]);
    forgetInMemory();
    restoreSavedToast();
    expect(getToasts()).toEqual([]);
  });

  it('goes along when they are sent on at once, and not to every page after it', () => {
    vi.useFakeTimers();
    vi.stubGlobal('sessionStorage', kept());
    toast('You are logged in');
    for (const there of [1, 1, 0]) {
      saveToastForNextPage();
      forgetInMemory();
      vi.advanceTimersByTime(4_000);
      restoreSavedToast();
      expect(getToasts()).toHaveLength(there);
    }
  });

  it('leaves behind what has something to press, which would not work there', () => {
    vi.stubGlobal('sessionStorage', kept());
    toast('Role changed to Finance: Farah Khan', {
      screenReaderText: 'Undo is at the top of the page.',
      action: { label: 'Undo', target: () => {} },
    });
    saveToastForNextPage();
    forgetInMemory();
    restoreSavedToast();
    expect(getToasts()).toEqual([]);
  });

  it('says nothing that is old by then', () => {
    vi.useFakeTimers();
    vi.stubGlobal('sessionStorage', kept());
    toast('You are signed out');
    saveToastForNextPage();
    forgetInMemory();
    vi.advanceTimersByTime(11_000);
    restoreSavedToast();
    expect(getToasts()).toEqual([]);
  });

  const forgetInMemory = () => {
    for (const one of getToasts()) {
      dismissToast(one);
    }
  };
});
