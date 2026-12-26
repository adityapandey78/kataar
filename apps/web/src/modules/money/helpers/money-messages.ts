import {
  PAYOUT_ACCOUNT_ERROR,
  PAYOUT_ACCOUNT_STATUS,
  PAYOUT_COOLING_HOURS,
  PAYOUT_DELAY_DAYS,
  PAYOUTS_ERROR,
} from '@kataar/shared';
import { SIGN } from '@/common/constants/moods';
import { ROUTE } from '@/common/constants/routes';
import { type ApiError, isOutcomeUnknown, messageOf, codeOf } from '@/common/services/api';
import type { NoticeContent } from '@/common/types/components';
import type { ActionMessages } from '@/common/types/helpers';
import { coolingEndsText, formatRupees } from '@/modules/money/helpers/payout-summary';
import type { AccountProblem } from '@/modules/money/types/helpers';
import type { PayoutAccount } from '@/modules/money/types/services';

const unknownOutcome: NonNullable<ActionMessages['unknownOutcome']> = {
  text: 'We could not tell if they were sent',
  screenReaderText:
    'We could not tell if your bank details were sent. Look at Payouts before you send them again.',
  action: { label: 'Open Payouts', target: ROUTE.PAYOUTS },
  // Sent twice, they could set up a second account
  reason:
    'Look at Payouts first: it shows which account is in use. Do not send the details again before that.',
};

export const setUpPayoutsMessages: ActionMessages = {
  success: {
    text: 'Bank details sent to Razorpay',
    screenReaderText: 'Bank details sent to Razorpay. You do not have to do anything now.',
    icon: SIGN.MONEY,
  },
  failure: { text: 'Bank details not sent', icon: SIGN.ALERT },
  unknownOutcome,
};

export const changeAccountMessages = (newLast4: string, oldLast4: string): ActionMessages => ({
  success: {
    text: `Payouts will go to the account ending ${newLast4}`,
    screenReaderText: `Payouts will go to the account ending ${newLast4}. None leaves for ${PAYOUT_COOLING_HOURS} hours, and every owner gets an email.`,
    icon: SIGN.MONEY,
  },
  failure: ({ code }) => ({ text: accountNotChangedText(code, oldLast4), icon: SIGN.ALERT }),
  unknownOutcome,
});

const accountNotChangedText = (code: string | null, oldLast4: string): string => {
  switch (code) {
    case PAYOUT_ACCOUNT_ERROR.REFUSED:
      return `Still the account ending ${oldLast4}. Payouts wait ${PAYOUT_COOLING_HOURS} hours.`;
    case PAYOUTS_ERROR.PROVIDER_UNAVAILABLE:
      // It may have taken the new account before it went silent
      return `Razorpay is not answering. Payouts wait ${PAYOUT_COOLING_HOURS} hours.`;
    default:
      return `Still the account ending ${oldLast4}`;
  }
};

const OUTCOME_UNKNOWN: AccountProblem = {
  title: 'We could not tell',
  text: unknownOutcome.reason,
  mustCheckPayouts: true,
};
const razorpayReasonText = ({ details: { reason } }: ApiError): string =>
  reason ? `Razorpay said: ${String(reason)}.` : 'Razorpay gave no reason.';

export const setUpProblem = (failure: unknown): AccountProblem => {
  if (isOutcomeUnknown(failure)) {
    return OUTCOME_UNKNOWN;
  }
  const refusal = failure as ApiError;
  return {
    title: 'Bank details not sent',
    text:
      refusal.code === PAYOUT_ACCOUNT_ERROR.REFUSED
        ? `${razorpayReasonText(refusal)} Correct the details and send them again.`
        : messageOf(refusal),
  };
};

/** Payouts stop before Razorpay is asked, so they wait after a refusal as well. */
export const changeAccountProblem = (failure: unknown, last4: string): AccountProblem => {
  if (isOutcomeUnknown(failure)) {
    return OUTCOME_UNKNOWN;
  }
  const refusal = failure as ApiError;
  const title = 'Bank account not changed';
  const waits = `no payout leaves for ${PAYOUT_COOLING_HOURS} hours.`;
  switch (refusal.code) {
    case PAYOUT_ACCOUNT_ERROR.REFUSED:
      return {
        title,
        text: `${razorpayReasonText(refusal)} The account ending ${last4} stays in use, but ${waits} Correct the details and send them again.`,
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

export const accountSavedNotice = (
  account: PayoutAccount,
  isFirst: boolean,
): { title: string; text: string } => {
  const until = `before ${coolingEndsText(account)}`;
  if (!isFirst) {
    return {
      title: 'Bank account changed',
      text: `Payouts will go to the account ending ${account.accountLast4}, and none leaves ${until}. Every owner gets an email about it.`,
    };
  }
  const whatHappensNow =
    account.status === PAYOUT_ACCOUNT_STATUS.CHECKING
      ? 'Razorpay is checking them. We ask once a day, and cannot say how long it takes.'
      : `No payout leaves ${until}. After that, your money goes out by itself when it is due.`;
  return {
    title: 'Bank details sent',
    text: `${whatHappensNow} You do not have to do anything.`,
  };
};

export const noAccountNotice = (
  waitingMinor: number,
  organization: string,
  canManage: boolean,
): NoticeContent => {
  const isMoneyWaiting = waitingMinor > 0;
  if (canManage) {
    return {
      title: 'Add your bank account',
      text: isMoneyWaiting
        ? `${formatRupees(waitingMinor)} is waiting for you. It stays yours, but it cannot leave until we know where to send it.`
        : `Money from ticket sales can leave ${PAYOUT_DELAY_DAYS} days after an event ends. Until there is an account, it waits here and stays yours.`,
      icon: SIGN.MONEY,
    };
  }
  const waiting = isMoneyWaiting
    ? `${formatRupees(waitingMinor)} is waiting, and stays with ${organization}. `
    : '';
  return {
    title: 'No bank account yet',
    text: `${waiting}Only an owner can add the account, so ask one of them.`,
    icon: SIGN.MONEY,
  };
};

export const accountRefusedNotice = (
  waitingMinor: number,
  organization: string,
  canManage: boolean,
): NoticeContent => {
  const owner = canManage ? 'yours' : `with ${organization}`;
  const waiting =
    waitingMinor > 0 ? `${formatRupees(waitingMinor)} waits, and stays ${owner}. ` : '';
  const whatToDo = canManage
    ? 'Check the account number, the IFSC and the name on the account, then send them again.'
    : 'Only an owner can check the bank details, so ask one of them.';
  return { title: 'Razorpay will not pay this account', text: waiting + whatToDo };
};

const NOT_DOWNLOADED = 'The file could not be made';
export const downloadMessages: ActionMessages = {
  success: {
    text: 'Orders downloaded',
    screenReaderText:
      'Orders downloaded. The file has names and email addresses. Share it with care.',
  },
  failure: NOT_DOWNLOADED,
  unknownOutcome: {
    text: NOT_DOWNLOADED,
    reason: `${NOT_DOWNLOADED}, and nothing was downloaded. Check your connection, then try again.`,
  },
};
export const downloadErrorText = (failure: unknown): string =>
  codeOf(failure)
    ? messageOf(failure)
    : `${NOT_DOWNLOADED}, and nothing was downloaded. Try again. For many orders, choose fewer days.`;
