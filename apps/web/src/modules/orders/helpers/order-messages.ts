import { REFUND_STATUS } from '@kataar/shared';
import { SIGN } from '@/common/constants/moods';
import { formatMoney, plural } from '@/common/helpers/format';
import type { ActionMessages } from '@/common/types/helpers';
import type { OrderDetails } from '@/common/types/services';
import type { RefundInfo } from '@/modules/orders/types/helpers';

export const formatOwedToBuyer = ({
  refunds,
  currency,
}: Pick<OrderDetails, 'refunds' | 'currency'>): string =>
  formatMoney(
    refunds
      .filter(({ status }) => status === REFUND_STATUS.FAILED)
      .reduce((sum, { amountMinor }) => sum + amountMinor, 0),
    currency,
  );

export const whoIsBuyer = ({ buyer }: Pick<OrderDetails, 'buyer'>): string =>
  buyer?.email ?? 'the buyer';

const outcomeUnknown = (money: string) => ({
  text: `We could not tell if it was refunded: ${money}`,
  reason:
    'We could not tell whether the refund was started. If this order still says sold, refund it again. The money is sent once.',
});

export const refundMessages = ({ money, buyer, tickets }: RefundInfo): ActionMessages => ({
  success: {
    text: `Refund on its way: ${money}`,
    screenReaderText: `${money} is on its way back to ${buyer}. ${plural(tickets, 'ticket')} no longer ${tickets === 1 ? 'works' : 'work'}.`,
    icon: SIGN.REFUND,
  },
  failure: { text: `Not refunded: ${money}`, icon: SIGN.ALERT },
  unknownOutcome: outcomeUnknown(money),
});

export const retryRefundMessages = ({
  money,
  buyer,
}: Pick<RefundInfo, 'money' | 'buyer'>): ActionMessages => ({
  success: {
    text: `Refund on its way again: ${money}`,
    screenReaderText: `${money} is on its way back to ${buyer} again.`,
    icon: SIGN.REFUND,
  },
  failure: { text: `The refund was not sent: ${money}`, icon: SIGN.ALERT },
  unknownOutcome: outcomeUnknown(money),
});

/** Nobody tries again by itself, so whoever reads it has to know that. */
export const refundRefusedText = (provider: string, owed: string, canRetry: boolean): string =>
  canRetry
    ? `${provider} did not send ${owed} back, so you still owe it to the buyer. We do not try again by ourselves.`
    : `${provider} did not send ${owed} back, so it is still owed to the buyer. Ask an owner, an admin, or someone in finance or support to send it again.`;
