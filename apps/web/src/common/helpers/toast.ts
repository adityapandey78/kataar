import { TOAST_TONE } from '@/common/constants/progress';
import { readFromTab, removeFromTab, saveInTab } from '@/common/helpers/tab-storage';
import { isOutcomeUnknown, messageOf } from '@/common/services/api';
import type { ToastContent, Toast, Undo } from '@/common/types/helpers';

/** Failed ones that wait. More would be a pile. */
const MAX_TOASTS = 3;
const SAVED_TOAST_KEY = 'toast';
const TOO_OLD_MS = 10_000;

const FAILED_SECONDS = 15;
const WORDS_PER_STEP = 6;

/** How long the text stays: six seconds for six words, two more for each six after them, and four more when there is something to press. */
export const toastDurationSeconds = ({
  tone,
  text,
  action,
}: Pick<Toast, 'tone' | 'text' | 'action'>): number => {
  if (tone === TOAST_TONE.FAILED) {
    return FAILED_SECONDS;
  }
  const extraSteps = Math.ceil(text.trim().split(/\s+/).length / WORDS_PER_STEP) - 1;
  return 6 + Math.min(extraSteps, 2) * 2 + (action ? 4 : 0);
};

let toasts: readonly Toast[] = [];
let lastId = 0;
const listeners = new Set<() => void>();

const setToasts = (next: readonly Toast[]) => {
  toasts = next;
  for (const notify of listeners) {
    notify();
  }
};

export const toast = (text: string, options: Omit<ToastContent, 'text'> = {}) =>
  void showToast(TOAST_TONE.DONE, { text, ...options });

export const toastFailed = (text: string, options: Omit<ToastContent, 'text'> = {}) =>
  void showToast(TOAST_TONE.FAILED, { text, ...options });

/** The newest lies on top, because it answers the last press. A failed one under it comes back afterwards; one that said "done" has been seen. */
const showToast = (
  tone: Toast['tone'],
  content: ToastContent,
  replaced = toasts.find(({ text }) => text === content.text),
): Toast => {
  const shown = {
    ...content,
    tone,
    id: replaced?.id ?? ++lastId,
    revision: (replaced?.revision ?? 0) + 1,
  };
  const waiting = toasts.filter((other) => other.id !== shown.id && other.tone !== TOAST_TONE.DONE);
  setToasts([shown, ...waiting].slice(0, MAX_TOASTS));
  return shown;
};

const isSameToast = (one: Toast, other: Toast) =>
  one.id === other.id && one.revision === other.revision;

/** Not when it was written on meanwhile: Undo pressed while it was leaving counts. */
export const dismissToast = (dismissed: Toast) =>
  setToasts(toasts.filter((shown) => !isSameToast(shown, dismissed)));

export const collapseToast = (collapsed: Toast) =>
  setToasts(
    toasts.map((shown) =>
      isSameToast(shown, collapsed) ? { ...shown, isCollapsed: true } : shown,
    ),
  );

export const restoreToasts = () =>
  setToasts(
    toasts.map((shown) =>
      shown.isCollapsed ? { ...shown, isCollapsed: false, revision: shown.revision + 1 } : shown,
    ),
  );

export const dismissToastsFor = (operation: object) =>
  setToasts(toasts.filter((shown) => shown.operation !== operation));

export const forgetToasts = () => setToasts([]);

/** Only where the API can really put it back, and where the page offers the same. */
export const undoAction = ({
  label = 'Undo',
  progressText,
  undo,
  whereToLook,
  failure = (error) => ({
    text: isOutcomeUnknown(error)
      ? 'We could not tell whether it was undone.'
      : `Not undone. ${messageOf(error)}`,
    action: whereToLook,
  }),
}: Undo): NonNullable<Toast['action']> => ({
  label,
  target: async (pressed) => {
    const busy = showToast(TOAST_TONE.BUSY, { text: progressText }, pressed);
    await undo().then(
      (content) => showToast(TOAST_TONE.DONE, content, busy),
      (error: unknown) => showToast(TOAST_TONE.FAILED, failure(error), busy),
    );
  },
});

/** Signing in and out load the page afresh, where nothing here survives. */
export const saveToastForNextPage = (): void => {
  // One with something to press would come back without it, and still speak of it
  const lastDone = toasts.find(({ tone, action }) => tone === TOAST_TONE.DONE && !action);
  if (!lastDone) {
    return;
  }
  const { text, screenReaderText, icon, leftPageAt = Date.now() } = lastDone;
  saveInTab(SAVED_TOAST_KEY, JSON.stringify({ text, screenReaderText, icon, leftPageAt }));
};

export const restoreSavedToast = (): void => {
  const saved = readFromTab(SAVED_TOAST_KEY);
  if (!saved) {
    return;
  }
  removeFromTab(SAVED_TOAST_KEY);
  const { text, ...options } = JSON.parse(saved) as Pick<
    Toast,
    'text' | 'screenReaderText' | 'icon'
  > & { leftPageAt: number };
  if (Date.now() - options.leftPageAt < TOO_OLD_MS) {
    toast(text, options);
  }
};

export const getToasts = () => toasts;
export const subscribeToToasts = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
