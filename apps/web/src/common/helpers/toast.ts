import type { Mark } from '@/common/components/moods';
import { TOAST_TONE, type ToastTone } from '@/common/constants/progress';

/**
 * A slip of paper that says what became of something a person did. It only repeats what the page shows or says too, so whoever misses it
 * loses nothing. A typing mistake is said at its field and not here.
 */
export interface Toast {
  id: number;
  /** Counts how often this slip was written on: each time its clock starts again and it is read out again. */
  turn: number;
  tone: ToastTone;
  /** Left out: a nod when it worked, "our fault" when it did not. */
  mark?: Mark;
  /** Its time is over, and only its stub is left. For failed ones, so that nobody misses one by looking away. */
  away?: boolean;
  /** The result first, the name last: only the end is cut when it is long. */
  words: string;
  /** For those who hear it: whole sentences, and the whole name. */
  spoken?: string;
  /** One way on at most: an address, or something to do. */
  way?: { words: string; go: string | ((slip: Toast) => unknown) };
  /** What `withdraw` finds it by, once it is no longer true. */
  about?: object;
  /** When it first left a page with them. Without it, it would come along to every page for ever. */
  since?: number;
}

export type Message = Omit<Toast, 'id' | 'turn' | 'tone' | 'away'>;

/** Failed ones that wait. More would be a pile. */
const MOST = 3;
const HANDED_OVER = 'kataar:toast';
const TOO_OLD_MS = 10_000;

const FAILED_SECONDS = 15;
const MORE_WORDS = 6;
/** How long the words stay: six seconds for six words, two more for each six after them, and four more when there is something to press. */
export const secondsFor = ({ tone, words, way }: Pick<Toast, 'tone' | 'words' | 'way'>): number => {
  if (tone === TOAST_TONE.FAILED) {
    return FAILED_SECONDS;
  }
  const more = Math.ceil(words.trim().split(/\s+/).length / MORE_WORDS) - 1;
  return 6 + Math.min(more, 2) * 2 + (way ? 4 : 0);
};

let toasts: readonly Toast[] = [];
let last = 0;
const listeners = new Set<() => void>();

const change = (next: readonly Toast[]) => {
  toasts = next;
  for (const tell of listeners) {
    tell();
  }
};

export const toast = (words: string, options: Omit<Message, 'words'> = {}) =>
  void put(TOAST_TONE.DONE, { words, ...options });
/** Leaves its stub behind until it is closed. */
export const toastFailed = (words: string, options: Omit<Message, 'words'> = {}) =>
  void put(TOAST_TONE.FAILED, { words, ...options });

/** The newest lies on top, because it answers the last press. A failed one under it comes back afterwards; one that said "done" has been seen. */
const put = (
  tone: Toast['tone'],
  message: Message,
  on = toasts.find(({ words }) => words === message.words),
): Toast => {
  const slip = { ...message, tone, id: on?.id ?? ++last, turn: (on?.turn ?? 0) + 1 };
  const waiting = toasts.filter((one) => one.id !== slip.id && one.tone !== TOAST_TONE.DONE);
  change([slip, ...waiting].slice(0, MOST));
  return slip;
};

/** Not when it was written on meanwhile: Undo pressed while it was leaving counts. */
export const dismiss = ({ id, turn }: Toast) =>
  change(toasts.filter((one) => one.id !== id || one.turn !== turn));

/** Its time is over. */
export const putAway = ({ id, turn }: Toast) =>
  change(toasts.map((one) => (one.id === id && one.turn === turn ? { ...one, away: true } : one)));
/** Every one that was put away comes back, with its full time. */
export const bringBack = () =>
  change(toasts.map((one) => (one.away ? { ...one, away: false, turn: one.turn + 1 } : one)));

/** What it said is no longer true. */
export const withdraw = (about: object) => change(toasts.filter((one) => one.about !== about));
export const forgetToasts = () => change([]);

interface Undo {
  /** Other than "Undo", where the page has a button of that name already. */
  words?: string;
  /** "Changing it back" */
  meanwhile: string;
  /** Puts back exactly what was there, and says what is true now. */
  run(): Promise<Message>;
  /** What is true now when it was not possible. */
  refused(error: unknown): Message;
}

/** Only where the API can really put it back, and where the page offers the same. The slip itself says how it goes, so a second press finds no button. */
export const undo = ({
  words = 'Undo',
  meanwhile,
  run,
  refused,
}: Undo): NonNullable<Toast['way']> => ({
  words,
  go: async (slip) => {
    const busy = put(TOAST_TONE.BUSY, { words: meanwhile }, slip);
    await run().then(
      (message) => put(TOAST_TONE.DONE, message, busy),
      (error: unknown) => put(TOAST_TONE.FAILED, refused(error), busy),
    );
  },
});

/** Signing in and out load the page afresh, where nothing here survives. What was just said goes on there. */
export const handOver = (): void => {
  // One with something to press would come back without it, and still speak of it
  const said = toasts.find(({ tone, way }) => tone === TOAST_TONE.DONE && !way);
  if (!said) {
    return;
  }
  try {
    const { words, spoken, mark, since = Date.now() } = said;
    sessionStorage.setItem(HANDED_OVER, JSON.stringify({ words, spoken, mark, since }));
  } catch {
    // Storage is switched off. The page itself shows what is true
  }
};

export const takeHandedOver = (): void => {
  try {
    const kept = sessionStorage.getItem(HANDED_OVER);
    if (!kept) {
      return;
    }
    sessionStorage.removeItem(HANDED_OVER);
    const { words, ...rest } = JSON.parse(kept) as Pick<Toast, 'words' | 'spoken' | 'mark'> & {
      since: number;
    };
    if (Date.now() - rest.since < TOO_OLD_MS) {
      toast(words, rest);
    }
  } catch {
    // As above
  }
};

/** For `useSyncExternalStore`. */
export const allToasts = () => toasts;
export const onToasts = (tell: () => void): (() => void) => {
  listeners.add(tell);
  return () => listeners.delete(tell);
};
