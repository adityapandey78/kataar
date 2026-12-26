'use client';
import { Button } from '@/common/components/button';
import { Notice } from '@/common/components/notice';
import { NOTICE_TONE } from '@/common/constants/looks';
import { PROVIDERS } from '@/common/helpers/order-text';
import { useAction } from '@/common/hooks/use-action';
import type { OrderDetails } from '@/common/types/services';
import {
  formatOwedToBuyer,
  refundRefusedText,
  retryRefundMessages,
  whoIsBuyer,
} from '@/modules/orders/helpers/order-messages';

export const RefundRefusedNotice = ({
  order,
  onRetry,
}: {
  order: OrderDetails;
  /** Null for those who may not. */
  onRetry: (() => Promise<unknown>) | null;
}) => {
  const { busy, error, run } = useAction();
  const owed = formatOwedToBuyer(order);
  const provider = order.provider ? PROVIDERS[order.provider] : 'The payment company';
  const messages = retryRefundMessages({ money: owed, buyer: whoIsBuyer(order) });
  return (
    <Notice
      tone={NOTICE_TONE.FAILED}
      title={error ? 'Refund not sent' : 'Refund refused'}
      action={
        onRetry && (
          <Button busy={busy} onClick={() => void run(onRetry, messages)}>
            Try the refund again
          </Button>
        )
      }
    >
      {error
        ? `${error} ${owed} is still owed to the buyer. Pressing again is safe: the money is sent once.`
        : refundRefusedText(provider, owed, onRetry !== null)}
    </Notice>
  );
};
