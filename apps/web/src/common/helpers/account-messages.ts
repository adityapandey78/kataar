import { ENTRY_WORD, type EntryWord } from '@/common/constants/account';
import { MOOD } from '@/common/constants/moods';
import type { ActionMessages } from '@/common/types/helpers';

/** Asking for a code or signing in once more does no harm, so nobody has to look first whether it worked. */
export const TRY_AGAIN: ActionMessages['unknownOutcome'] = {
  text: 'No answer came',
  reason: 'No answer came. Check your connection, then try again.',
};

const leaving = (word: EntryWord): ActionMessages => {
  const still = { text: `You are still ${word} in`, icon: 'alert' } as const;
  return {
    success: {
      text: `You are ${word} out`,
      screenReaderText: `You are ${word} out on this device.`,
      icon: MOOD.FAREWELL,
    },
    failure: still,
    // Also without an answer, because only the answer takes the cookie away, and on a shared computer nothing else matters
    unknownOutcome: {
      ...still,
      reason: `You are still ${word} in on this device. Check your connection, then try again.`,
    },
  };
};
export const SIGNED_OUT = leaving(ENTRY_WORD.SIGNED);
export const LOGGED_OUT = leaving(ENTRY_WORD.LOGGED);

const entering = (word: EntryWord): ActionMessages<string> => ({
  success: (email) => `You are ${word} in as ${email}`,
  failure: `You are not ${word} in yet`,
  unknownOutcome: TRY_AGAIN,
});
export const SIGNED_IN = entering(ENTRY_WORD.SIGNED);
export const LOGGED_IN = entering(ENTRY_WORD.LOGGED);

export const PASSKEY_ADDED: ActionMessages = {
  success: { text: 'Passkey added. Next time, sign in without a code.', icon: MOOD.SAFE },
  failure: 'No passkey was added',
};
