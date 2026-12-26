import { capitalize } from '@/common/helpers/format';
import { toast } from '@/common/helpers/toast';
import type { ActionMessages, ToastContent } from '@/common/types/helpers';

export const UNDO_IS_AT_TOP = 'Undo is at the top of the page.';

export const unsureIfSaved = (what: string) => ({
  text: `We could not tell if it was saved: ${what}`,
  reason: 'We could not tell whether it was saved. Press Save again: that is safe.',
});

/** `what` as in "the poster of Monsoon". */
export const notSaved = (
  what: string,
  verb: 'was' | 'were' = 'was',
): Pick<ActionMessages, 'failure' | 'unknownOutcome'> => ({
  failure: {
    text: `Not saved: ${what}`,
    screenReaderText: `${capitalize(what)} ${verb} not saved.`,
  },
  unknownOutcome: unsureIfSaved(what),
});

export const unsureIfWorked = (name: string) => {
  const text = `We could not tell if it worked: ${name}`;
  return {
    text,
    screenReaderText: `${text}. Press the button again. That is safe.`,
    reason: 'We could not tell whether it worked. Press the button again: that is safe.',
  };
};

export const undoInForm = (
  putBack: () => void,
  { text, ...options }: ToastContent,
): ToastContent['action'] => ({
  label: 'Undo',
  target: () => {
    putBack();
    toast(text, options);
  },
});
