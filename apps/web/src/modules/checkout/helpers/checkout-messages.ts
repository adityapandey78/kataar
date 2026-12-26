import { PAYMENTS_ERROR } from '@kataar/shared';
import { MOOD, SIGN } from '@/common/constants/moods';
import { SOUND } from '@/common/constants/sounds';
import { plural } from '@/common/helpers/format';
import {
  type ApiError,
  isOutcomeUnknown,
  messageOf,
  codeOf,
  statusOf,
} from '@/common/services/api';
import type { ActionMessages } from '@/common/types/helpers';
import type { PaymentAttempt, Problem } from '@/modules/checkout/types/helpers';

const SIGNED_OUT: Problem = {
  title: 'You have been signed out',
  text: 'Your tickets stay held until your time runs out. Sign in again to pay for them.',
  needsSignIn: true,
};

export const CONNECTION_LOST: Problem = {
  title: 'No connection right now',
  text: 'Your tickets stay held until your time runs out. This page keeps trying, so you do not have to load it again.',
  icon: MOOD.PATIENCE,
};
const WINDOW_NOT_OPENED: Problem = {
  title: 'The payment window did not open',
  text: 'Nothing was charged, and your tickets are still held. Check your connection, then press Pay again.',
};
export const WINDOW_CLOSED = {
  title: 'No payment has reached us',
  text: 'The payment window is closed. If money left your account, wait here and do not pay again. If not, you can still pay.',
} satisfies Problem;

export const paymentMessages = (
  mayHavePaidBefore: boolean,
): Pick<ActionMessages, 'failure' | 'unknownOutcome'> => {
  const failure = {
    text: mayHavePaidBefore
      ? WINDOW_CLOSED.title
      : 'The payment did not open. Nothing was charged.',
    icon: SIGN.ALERT,
  };
  const { text: reason } = mayHavePaidBefore ? WINDOW_CLOSED : WINDOW_NOT_OPENED;
  return { failure, unknownOutcome: { ...failure, reason } };
};

const TICKETS_UNCERTAIN = {
  text: 'We could not tell if the tickets are yours',
  reason:
    'You may have your tickets already. This page keeps looking and shows them by itself. You cannot get them twice.',
};

export const purchaseMessages = (eventName: string, ticketCount: number): ActionMessages => ({
  success: {
    ...(ticketCount === 1
      ? {
          text: `You are in: ${eventName}`,
          screenReaderText: `Your ticket for ${eventName} is in My tickets, and in your email.`,
        }
      : {
          text: `${ticketCount} tickets are yours: ${eventName}`,
          screenReaderText: `${ticketCount} tickets for ${eventName} are yours. They are in My tickets, and in your email.`,
        }),
    icon: MOOD.JOY,
    sound: SOUND.PRINT,
  },
  failure: 'You do not have the tickets yet',
  unknownOutcome: TICKETS_UNCERTAIN,
});

export const releaseMessages = (
  eventName: string,
  ticketCount: number,
  isOnSale: boolean,
): ActionMessages => {
  const tickets = plural(ticketCount, 'ticket');
  const backOnSale = ticketCount === 1 ? ' It is back on sale.' : ' They are back on sale.';
  const consequence = isOnSale ? backOnSale : '';
  return {
    success: {
      text: `You let ${tickets} go.${consequence}`,
      screenReaderText: `You let ${tickets} for ${eventName} go.${consequence}`,
      icon: MOOD.FAREWELL,
    },
    failure: {
      text: ticketCount === 1 ? 'Your ticket is still held' : 'Your tickets are still held',
      icon: SIGN.ALERT,
    },
    unknownOutcome: {
      text: 'We could not tell if the tickets were let go',
      reason: 'We could not tell whether they were let go. Press the button again: that is safe.',
    },
  };
};

const CLAIM_OUTCOME_UNKNOWN: Problem = {
  title: 'We could not tell',
  text: TICKETS_UNCERTAIN.reason,
  icon: MOOD.PATIENCE,
};

const DID_NOT_OPEN: ReadonlySet<string | null> = new Set([
  PAYMENTS_ERROR.PROVIDER_UNAVAILABLE,
  PAYMENTS_ERROR.PROVIDER_REFUSED,
]);

export const toPaymentProblem = (
  error: unknown,
  { isFree, mayHavePaidBefore }: PaymentAttempt,
): Problem => {
  if (isFree && isOutcomeUnknown(error)) {
    return CLAIM_OUTCOME_UNKNOWN;
  }
  const code = codeOf(error);
  // This time nothing was charged, and perhaps in the window before
  if (mayHavePaidBefore && (isOutcomeUnknown(error) || DID_NOT_OPEN.has(code))) {
    return WINDOW_CLOSED;
  }
  if (isOutcomeUnknown(error)) {
    return WINDOW_NOT_OPENED;
  }
  const status = statusOf(error);
  if (status === 401) {
    return SIGNED_OUT;
  }
  switch (code) {
    case PAYMENTS_ERROR.PROVIDER_UNAVAILABLE:
      return status === 502
        ? {
            title: 'Razorpay is not answering',
            text: 'Nothing was charged, and your tickets stay held until your time runs out. Wait a moment, then press Pay again.',
          }
        : {
            title: 'This store cannot take payments now',
            text: 'Nothing was charged. Your tickets stay held until your time runs out, but we do not know if paying will work before then.',
          };
    case PAYMENTS_ERROR.PROVIDER_REFUSED:
      return {
        title: 'Razorpay could not open this payment',
        text: 'Nothing was charged, and your tickets are still held. Press Pay once more.',
      };
    default:
      return { text: messageOf(error) };
  }
};

/** Asking for the order was refused, and would be again. */
export const toOrderProblem = (refusal: ApiError, email: string): Problem => {
  switch (refusal.status) {
    case 401:
      return SIGNED_OUT;
    case 400:
    case 404:
      return {
        title: 'We could not find this order',
        text: `You are signed in as ${email}. Did you choose the tickets with another email? Then sign in with that one. Tickets you have paid for are in My tickets.`,
        icon: MOOD.OOPS,
      };
    default:
      return { text: messageOf(refusal) };
  }
};
