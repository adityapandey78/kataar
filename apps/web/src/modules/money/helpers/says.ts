import {
  PAYOUT_ACCOUNT_ERROR,
  PAYOUT_ACCOUNT_STATUS,
  PAYOUT_COOLING_HOURS,
  PAYOUT_CURRENCY,
  PAYOUT_DELAY_DAYS,
  PAYOUTS_ERROR,
} from '@kataar/shared';
import type { Told } from '@/common/components/notice';
import { SIGN } from '@/common/constants/moods';
import { formatMoney } from '@/common/helpers/format';
import type { Says } from '@/common/helpers/operation';
import { type ApiError, isUnanswered, messageOf } from '@/common/services/api';
import { coolingEndsText } from '@/modules/money/helpers/outlook';
import type { Account } from '@/modules/money/services/payouts-api';

export const PAYOUTS = '/dashboard/money/payouts';

const unsure = {
  words: 'We could not tell if they were sent',
  spoken:
    'We could not tell if your bank details were sent. Look at Payouts before you send them again.',
  way: { words: 'Open Payouts', go: PAYOUTS },
  // Sent twice, they could set up a second account
  reason:
    'Look at Payouts first: it shows which account is in use. Do not send the details again before that.',
};

export const setUpSays: Says = {
  done: {
    words: 'Bank details sent to Razorpay',
    spoken: 'Bank details sent to Razorpay. You do not have to do anything now.',
    mark: SIGN.MONEY,
  },
  failed: { words: 'Bank details not sent', mark: SIGN.ALERT },
  unsure,
};

export const changeSays = (to: string, from: string): Says => {
  const whatStays = (code: string | null): string => {
    switch (code) {
      case PAYOUT_ACCOUNT_ERROR.REFUSED:
        return `Still the account ending ${from}. Payouts wait ${PAYOUT_COOLING_HOURS} hours.`;
      case PAYOUTS_ERROR.PROVIDER_UNAVAILABLE:
        // It may have taken the new account before it went silent
        return `Razorpay is not answering. Payouts wait ${PAYOUT_COOLING_HOURS} hours.`;
      default:
        return `Still the account ending ${from}`;
    }
  };

  return {
    done: {
      words: `Payouts will go to the account ending ${to}`,
      spoken: `Payouts will go to the account ending ${to}. None leaves for ${PAYOUT_COOLING_HOURS} hours, and every owner gets an email.`,
      mark: SIGN.MONEY,
    },
    failed: ({ code }) => ({ words: whatStays(code), mark: SIGN.ALERT }),
    unsure,
  };
};

/** `look`: they have to look at Payouts before they do anything else. */
export type NotTaken = Told & { look?: boolean };

const UNSURE: NotTaken = { title: 'We could not tell', text: unsure.reason, look: true };
const theySaid = ({ details: { reason } }: ApiError) =>
  reason ? `Razorpay said: ${String(reason)}.` : 'Razorpay gave no reason.';

export const whyNotSent = (failure: unknown): NotTaken => {
  if (isUnanswered(failure)) {
    return UNSURE;
  }
  const refusal = failure as ApiError;
  return {
    title: 'Bank details not sent',
    text:
      refusal.code === PAYOUT_ACCOUNT_ERROR.REFUSED
        ? `${theySaid(refusal)} Correct the details and send them again.`
        : messageOf(refusal),
  };
};

/** Payouts stop before Razorpay is asked, so they wait after a refusal as well. */
export const whyNotChanged = (failure: unknown, last4: string): NotTaken => {
  if (isUnanswered(failure)) {
    return UNSURE;
  }
  const refusal = failure as ApiError;
  const title = 'Bank account not changed';
  const waits = `no payout leaves for ${PAYOUT_COOLING_HOURS} hours.`;
  switch (refusal.code) {
    case PAYOUT_ACCOUNT_ERROR.REFUSED:
      return {
        title,
        text: `${theySaid(refusal)} The account ending ${last4} stays in use, but ${waits} Correct the details and send them again.`,
      };
    case PAYOUTS_ERROR.PROVIDER_UNAVAILABLE:
      return {
        title: 'Razorpay is not answering',
        text: `We could not tell whether it took the new account, so ${waits} Send the details again in a moment.`,
      };
    default:
      return { title, text: messageOf(refusal) };
  }
};

export const savedWords = (account: Account, first: boolean): { title: string; text: string } => {
  const until = `before ${coolingEndsText(account)}`;
  if (!first) {
    return {
      title: 'Bank account changed',
      text: `Payouts will go to the account ending ${account.accountLast4}, and none leaves ${until}. Every owner gets an email about it.`,
    };
  }
  const text =
    account.status === PAYOUT_ACCOUNT_STATUS.CHECKING
      ? 'Razorpay is checking them. We ask once a day, and cannot say how long it takes.'
      : `No payout leaves ${until}. After that, your money goes out by itself when it is due.`;
  return { title: 'Bank details sent', text: `${text} You do not have to do anything.` };
};

const waiting = (minor: number) => formatMoney(minor, PAYOUT_CURRENCY);

export const noAccountYet = (minor: number, organization: string, mayManage: boolean): Told => {
  if (mayManage) {
    const text =
      minor > 0
        ? `${waiting(minor)} is waiting for you. It stays yours, but it cannot leave until we know where to send it.`
        : `Money from ticket sales can leave ${PAYOUT_DELAY_DAYS} days after an event ends. Until there is an account, it waits here and stays yours.`;
    return { title: 'Add your bank account', text, mark: SIGN.MONEY };
  }
  const money = minor > 0 ? `${waiting(minor)} is waiting, and stays with ${organization}. ` : '';
  return {
    title: 'No bank account yet',
    text: `${money}Only an owner can add the account, so ask one of them.`,
    mark: SIGN.MONEY,
  };
};

export const accountRefused = (minor: number, organization: string, mayManage: boolean): Told => {
  const title = 'Razorpay will not pay this account';
  const whose = mayManage ? 'yours' : `with ${organization}`;
  const money = minor > 0 ? `${waiting(minor)} waits, and stays ${whose}. ` : '';
  return {
    title,
    text:
      money +
      (mayManage
        ? 'Check the account number, the IFSC and the name on the account, then send them again.'
        : 'Only an owner can check the bank details, so ask one of them.'),
  };
};

const NO_FILE = 'The file could not be made';
export const downloadSays: Says = {
  done: {
    words: 'Orders downloaded',
    spoken: 'Orders downloaded. The file has names and email addresses. Share it with care.',
  },
  failed: NO_FILE,
  unsure: {
    words: NO_FILE,
    reason: `${NO_FILE}, and nothing was downloaded. Check your connection, then try again.`,
  },
};
export const whyNoFile = (failure: unknown): string =>
  (failure as ApiError).code
    ? messageOf(failure)
    : `${NO_FILE}, and nothing was downloaded. Try again. For many orders, choose fewer days.`;
