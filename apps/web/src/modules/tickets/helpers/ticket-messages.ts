import { MOOD, SIGN } from '@/common/constants/moods';
import { plural } from '@/common/helpers/format';
import { messageOf, statusOf } from '@/common/services/api';
import type { ActionMessages } from '@/common/types/helpers';

export const STOP_MAILS_MESSAGES: ActionMessages = {
  success: { text: 'No more mails about this event', icon: SIGN.MAIL },
  failure: 'Not stopped yet',
  unknownOutcome: {
    text: 'We could not tell if it was stopped',
    reason: 'No answer came. Check your connection, then press it again. That does no harm.',
  },
};

/** The code is the only thing that can be wrong, and nobody typed it. */
export const explainNotStopped = (error: unknown): string =>
  statusOf(error) === 400
    ? 'This link is not whole. Open it from our mail again, or stop it in My tickets.'
    : messageOf(error);

/** `refund` is what comes back. Null: the tickets were free. */
export const returnMessages = (
  eventName: string,
  ticketCount: number,
  refund: string | null,
): ActionMessages => {
  const tickets = `${plural(ticketCount, 'ticket')} for ${eventName}`;
  const moneyBack = refund
    ? ` ${refund} is on its way. Banks usually take 5 to 7 working days.`
    : '';
  const uncertain = `We could not tell if it worked: ${eventName}`;
  return {
    success: {
      text: `Given back: ${tickets}`,
      screenReaderText: `Given back: ${tickets}.${moneyBack}`,
      icon: MOOD.FAREWELL,
    },
    failure: `Not given back: ${tickets}`,
    unknownOutcome: {
      text: uncertain,
      screenReaderText: `${uncertain}. Press the button again. That is safe.`,
      reason: 'We could not tell whether it worked. Press the button again: that is safe.',
    },
  };
};
