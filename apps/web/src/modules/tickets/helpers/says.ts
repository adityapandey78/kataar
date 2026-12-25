import { MOOD, SIGN } from '@/common/constants/moods';
import { plural } from '@/common/helpers/format';
import type { Says } from '@/common/helpers/operation';
import { ApiError, messageOf } from '@/common/services/api';

export const NO_MORE_MAILS: Says = {
  done: { words: 'No more mails about this event', mark: SIGN.MAIL },
  failed: 'Not stopped yet',
  unsure: {
    words: 'We could not tell if it was stopped',
    reason: 'No answer came. Check your connection, then press it again. That does no harm.',
  },
};

/** The code is the only thing that can be wrong, and nobody typed it. */
export const whyNotStopped = (error: unknown): string =>
  error instanceof ApiError && error.status === 400
    ? 'This link is not whole. Open it from our mail again, or stop it in My tickets.'
    : messageOf(error);

/** `money` is what comes back. Null: the tickets were free. */
export const givenBack = (event: string, tickets: number, money: string | null): Says => {
  const what = `${plural(tickets, 'ticket')} for ${event}`;
  const unsure = `We could not tell if it worked: ${event}`;
  return {
    done: {
      words: `Given back: ${what}`,
      spoken: `Given back: ${what}.${money === null ? '' : ` ${money} is on its way. Banks usually take 5 to 7 working days.`}`,
      mark: MOOD.FAREWELL,
    },
    failed: `Not given back: ${what}`,
    unsure: {
      words: unsure,
      spoken: `${unsure}. Press the button again. That is safe.`,
      reason: 'We could not tell whether it worked. Press the button again: that is safe.',
    },
  };
};
