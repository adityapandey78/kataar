import { TOAST_TONE } from '@/common/constants/progress';
import type { Sound } from '@/common/constants/sounds';
import { isSlip } from '@/common/helpers/auth-message';
import { play } from '@/common/helpers/sound';
import { allToasts, dismiss, type Message, toast, toastFailed } from '@/common/helpers/toast';
import { type ApiError, isUnanswered } from '@/common/services/api';

/** The person thought better of it before anything was done. There is nothing to say about that. */
export class Stopped extends Error {}

type Said = string | Message;
/** Only what the person waited for has a sound. A refund or a cancellation never does. */
type Done = string | (Message & { sound?: Sound });

/** What is said about something a person asked for, whichever way it goes. */
export interface Says<Answer = unknown> {
  /** What is true now. */
  done: Done | ((answer: Answer) => Done);
  /** What is still true. Why it was refused is said on the page. */
  failed: Said | ((refusal: ApiError) => Said);
  /** No answer came, so neither may be said. */
  unsure?: Message & {
    /** On the page: whether asking again is safe, and where to look. */
    reason: string;
  };
}

const asMessage = (said: Done): Exclude<Done, string> =>
  typeof said === 'string' ? { words: said } : said;

export const announceDone = <Answer>(about: object, says: Says<Answer>, answer: Answer): void => {
  const { done } = says;
  const { words, sound, ...rest } = asMessage(typeof done === 'function' ? done(answer) : done);
  takeBack(about, says, words);
  toast(words, rest);
  if (sound) {
    play(sound);
  }
};

export const announceFailed = (
  about: object,
  says: Pick<Says, 'failed' | 'unsure'>,
  error: unknown,
): void => {
  if (isSlip(error)) {
    return;
  }
  const { failed, unsure } = says;

  const message = (): Message => {
    if (isUnanswered(error)) {
      return unsure ?? { words: 'We could not tell whether it worked' };
    }
    return asMessage(typeof failed === 'function' ? failed(error as ApiError) : failed);
  };
  const { words, spoken, mark, way } = message();
  takeBack(about, says, words);
  toastFailed(words, { spoken, mark, way, about });
};

/**
 * What was said about the same thing before is no longer true, also when it was said on another page. It is found by its words, because
 * one button may be about many people, and what failed for one stays true when it works for another. Only words that depend on the
 * refusal cannot be known here, and then it is the button that counts.
 */
const takeBack = (
  about: object,
  { failed, unsure }: Pick<Says, 'failed' | 'unsure'>,
  now: string,
): void => {
  const before = typeof failed === 'function' ? null : asMessage(failed).words;
  for (const one of allToasts()) {
    const same =
      one.words === before ||
      one.words === unsure?.words ||
      (before === null && one.about === about);
    if (one.tone === TOAST_TONE.FAILED && same && one.words !== now) {
      dismiss(one);
    }
  }
};

/** What to say on the page. */
export const reasonFor = (
  error: unknown,
  says: Pick<Says, 'unsure'> | undefined,
  explain: (error: unknown) => string,
): string => (says?.unsure && isUnanswered(error) ? says.unsure.reason : explain(error));
