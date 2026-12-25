import { ENTRY_WORD, type EntryWord } from '@/common/constants/account';
import { MOOD } from '@/common/constants/moods';
import type { Says } from '@/common/helpers/operation';

/** Asking for a code or signing in once more does no harm, so nobody has to look first whether it worked. */
export const TRY_AGAIN: Says['unsure'] = {
  words: 'No answer came',
  reason: 'No answer came. Check your connection, then try again.',
};

// Buyers sign in and organizers log in, and each hears the word of the page they are on
const leaving = (word: EntryWord): Says => {
  const still = { words: `You are still ${word} in`, mark: 'alert' } as const;
  return {
    done: {
      words: `You are ${word} out`,
      spoken: `You are ${word} out on this device.`,
      mark: MOOD.FAREWELL,
    },
    failed: still,
    // Also without an answer, because only the answer takes the cookie away, and on a shared computer nothing else matters
    unsure: {
      ...still,
      reason: `You are still ${word} in on this device. Check your connection, then try again.`,
    },
  };
};
export const SIGNED_OUT = leaving(ENTRY_WORD.SIGNED);
export const LOGGED_OUT = leaving(ENTRY_WORD.LOGGED);

/** Asks for the email they came in with. */
const entering = (word: EntryWord): Says<string> => ({
  done: (email) => `You are ${word} in as ${email}`,
  failed: `You are not ${word} in yet`,
  unsure: TRY_AGAIN,
});
export const SIGNED_IN = entering(ENTRY_WORD.SIGNED);
export const LOGGED_IN = entering(ENTRY_WORD.LOGGED);

export const PASSKEY_ADDED: Says = {
  done: { words: 'Passkey added. Next time, sign in without a code.', mark: MOOD.SAFE },
  failed: 'No passkey was added',
};
