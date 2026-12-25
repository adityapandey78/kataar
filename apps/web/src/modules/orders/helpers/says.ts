import { REFUND_STATUS } from '@kataar/shared';
import { SIGN } from '@/common/constants/moods';
import { formatMoney, plural } from '@/common/helpers/format';
import type { Says } from '@/common/helpers/operation';
import type { OrderDetails } from '@/common/services/sales';

/** What the payment company would not send back. */
export const owedIn = ({ refunds, currency }: Pick<OrderDetails, 'refunds' | 'currency'>): string =>
  formatMoney(
    refunds
      .filter(({ status }) => status === REFUND_STATUS.FAILED)
      .reduce((sum, { amountMinor }) => sum + amountMinor, 0),
    currency,
  );

interface About {
  money: string;
  buyer: string;
  tickets: number;
}

const unsure = (money: string) => ({
  words: `We could not tell if it was refunded: ${money}`,
  reason:
    'We could not tell whether the refund was started. If this order still says sold, refund it again. The money is sent once.',
});

export const refundSays = ({ money, buyer, tickets }: About): Says => ({
  done: {
    words: `Refund on its way: ${money}`,
    spoken: `${money} is on its way back to ${buyer}. ${plural(tickets, 'ticket')} no longer ${tickets === 1 ? 'works' : 'work'}.`,
    mark: SIGN.REFUND,
  },
  failed: { words: `Not refunded: ${money}`, mark: SIGN.ALERT },
  unsure: unsure(money),
});

export const retrySays = ({ money, buyer }: Pick<About, 'money' | 'buyer'>): Says => ({
  done: {
    words: `Refund on its way again: ${money}`,
    spoken: `${money} is on its way back to ${buyer} again.`,
    mark: SIGN.REFUND,
  },
  failed: { words: `The refund was not sent: ${money}`, mark: SIGN.ALERT },
  unsure: unsure(money),
});

/** Nobody tries again by itself, so whoever reads it has to know that. */
export const refundRefused = (provider: string, owed: string, mayRetry: boolean): string =>
  mayRetry
    ? `${provider} did not send ${owed} back, so you still owe it to the buyer. We do not try again by ourselves.`
    : `${provider} did not send ${owed} back, so it is still owed to the buyer. Ask an owner, an admin, or someone in finance or support to send it again.`;
