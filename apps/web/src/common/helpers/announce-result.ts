import { TOAST_TONE } from '@/common/constants/progress';
import { isSilentError } from '@/common/helpers/auth-message';
import { logFailure } from '@/common/helpers/log-failure';
import { playSound } from '@/common/helpers/sound';
import { getToasts, dismissToast, toast, toastFailed } from '@/common/helpers/toast';
import { type ApiError, isOutcomeUnknown } from '@/common/services/api';
import type { SuccessText, ToastContent, ActionMessages } from '@/common/types/helpers';

/** Before anything was done, so nothing is said about it. */
export class ActionCancelledError extends Error {}

const asMessage = (message: SuccessText): Exclude<SuccessText, string> =>
  typeof message === 'string' ? { text: message } : message;

export const announceDone = <Answer>(
  operation: object,
  messages: ActionMessages<Answer>,
  answer: Answer,
): void => {
  const { success } = messages;
  const { text, sound, ...rest } = asMessage(
    typeof success === 'function' ? success(answer) : success,
  );
  dismissOutdatedFailures(operation, messages, text);
  toast(text, rest);
  if (sound) {
    playSound(sound);
  }
};

export const announceFailed = (
  operation: object,
  messages: Pick<ActionMessages, 'failure' | 'unknownOutcome'>,
  error: unknown,
): void => {
  if (isSilentError(error)) {
    return;
  }
  logFailure(error);
  const { failure, unknownOutcome } = messages;
  const toMessage = (): ToastContent => {
    if (isOutcomeUnknown(error)) {
      return unknownOutcome ?? { text: 'We could not tell whether it worked' };
    }
    return asMessage(typeof failure === 'function' ? failure(error as ApiError) : failure);
  };
  const { text, screenReaderText, icon, action } = toMessage();
  dismissOutdatedFailures(operation, messages, text);
  toastFailed(text, { screenReaderText, icon, action, operation });
};

/**
 * What was said about the same thing before is no longer true, also when it was said on another page. It is found by its words, because
 * one button may be about many people, and what failed for one stays true when it works for another. Only words that depend on the
 * refusal cannot be known here, and then it is the button that counts.
 */
const dismissOutdatedFailures = (
  operation: object,
  { failure, unknownOutcome }: Pick<ActionMessages, 'failure' | 'unknownOutcome'>,
  newText: string,
): void => {
  const failureText = typeof failure === 'function' ? null : asMessage(failure).text;
  for (const toast of getToasts()) {
    const isAboutTheSame =
      toast.text === failureText ||
      toast.text === unknownOutcome?.text ||
      (failureText === null && toast.operation === operation);
    if (toast.tone === TOAST_TONE.FAILED && isAboutTheSame && toast.text !== newText) {
      dismissToast(toast);
    }
  }
};

export const reasonFor = (
  error: unknown,
  messages: Pick<ActionMessages, 'unknownOutcome'> | undefined,
  explain: (error: unknown) => string,
): string =>
  messages?.unknownOutcome && isOutcomeUnknown(error)
    ? messages.unknownOutcome.reason
    : explain(error);
