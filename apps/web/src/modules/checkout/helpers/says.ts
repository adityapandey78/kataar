import { PAYMENTS_ERROR } from '@kataar/shared';
import type { Told } from '@/common/components/notice';
import { MOOD, SIGN } from '@/common/constants/moods';
import { SOUND } from '@/common/constants/sounds';
import { plural } from '@/common/helpers/format';
import type { Says } from '@/common/helpers/operation';
import { type ApiError, isUnanswered, messageOf } from '@/common/services/api';

/** Why it does not go on. `signIn`: only signing in again helps. */
export type Problem = Told & { signIn?: boolean };

const SIGNED_OUT: Problem = {
  title: 'You have been signed out',
  text: 'Your tickets stay held until your time runs out. Sign in again to pay for them.',
  signIn: true,
};

export const OFFLINE: Problem = {
  title: 'No connection right now',
  text: 'Your tickets stay held until your time runs out. This page keeps trying, so you do not have to load it again.',
  mark: MOOD.PATIENCE,
};
export const NO_WINDOW: Problem = {
  title: 'The payment window did not open',
  text: 'Nothing was charged, and your tickets are still held. Check your connection, then press Pay again.',
};
export const LEFT_WINDOW: Problem = {
  title: 'No payment has reached us',
  text: 'The payment window is closed. If money left your account, wait here and do not pay again. If not, you can still pay.',
};

/** Nothing can have been paid before their window opens, whether or not an answer came. */
const NOT_OPENED = {
  words: 'The payment did not open. Nothing was charged.',
  mark: 'alert',
} as const;
export const paySays: Pick<Says, 'failed' | 'unsure'> = {
  failed: NOT_OPENED,
  unsure: { ...NOT_OPENED, reason: NO_WINDOW.text },
};
export const LEFT_WORDS = 'No payment has reached us';

export const boughtSays = (event: string, count: number): Says => ({
  done:
    count === 1
      ? {
          words: `You are in: ${event}`,
          spoken: `Your ticket for ${event} is in My tickets, and in your email.`,
          mark: MOOD.JOY,
          sound: SOUND.PRINT,
        }
      : {
          words: `${count} tickets are yours: ${event}`,
          spoken: `${count} tickets for ${event} are yours. They are in My tickets, and in your email.`,
          mark: MOOD.JOY,
          sound: SOUND.PRINT,
        },
  failed: 'You do not have the tickets yet',
  unsure: {
    words: 'We could not tell if the tickets are yours',
    reason:
      'You may have your tickets already. This page keeps looking and shows them by itself. You cannot get them twice.',
  },
});

export const letGoSays = (event: string, count: number, onSale: boolean): Says => {
  const tickets = plural(count, 'ticket');
  const again = count === 1 ? ' It is back on sale.' : ' They are back on sale.';
  return {
    done: {
      words: `You let ${tickets} go.${onSale ? again : ''}`,
      spoken: `You let ${tickets} for ${event} go.${onSale ? again : ''}`,
      mark: MOOD.FAREWELL,
    },
    failed: {
      words: count === 1 ? 'Your ticket is still held' : 'Your tickets are still held',
      mark: SIGN.ALERT,
    },
    unsure: {
      words: 'We could not tell if the tickets were let go',
      reason: 'We could not tell whether they were let go. Press the button again: that is safe.',
    },
  };
};

/** `free`: there is nothing to pay, so asking is all it takes to get them. */
export const whyNotPaid = (failure: unknown, free: boolean): Problem => {
  if (isUnanswered(failure)) {
    return free
      ? { title: 'We could not tell', text: boughtSays('', 0).unsure!.reason, mark: MOOD.PATIENCE }
      : NO_WINDOW;
  }
  const { status, code } = failure as ApiError;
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
      return { text: messageOf(failure) };
  }
};

/** Asking for the order was refused, and would be again. */
export const whyNoOrder = (refusal: ApiError, email: string): Problem => {
  switch (refusal.status) {
    case 401:
      return SIGNED_OUT;
    case 400:
    case 404:
      return {
        title: 'We could not find this order',
        text: `You are signed in as ${email}. Did you choose the tickets with another email? Then sign in with that one. Tickets you have paid for are in My tickets.`,
        mark: MOOD.OOPS,
      };
    default:
      return { text: messageOf(refusal) };
  }
};
