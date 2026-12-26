'use client';
import type { ReactNode } from 'react';
import { ORDER_STATUS } from '@kataar/shared';
import type { OrderDetails } from '@/common/types/services';
import { RefundRefusedNotice } from '@/modules/orders/components/refund-refused-notice';

export const OrderStatusNote = ({
  order,
  onRetryRefund,
}: {
  order: OrderDetails;
  /** Null for those who may not. */
  onRetryRefund: (() => Promise<unknown>) | null;
}) => {
  const { status, lines, payment, totalMinor, event } = order;
  const nothingSoldNote = lines.length === 0 && (
    <Sentence>
      {event.cancelled
        ? 'The event is cancelled'
        : 'The payment arrived after the seats were let go'}
      , so nothing was sold and the money goes back.
    </Sentence>
  );
  if (order.refundRefused) {
    return (
      <>
        {nothingSoldNote}
        <RefundRefusedNotice order={order} onRetry={onRetryRefund} />
      </>
    );
  }
  switch (status) {
    case ORDER_STATUS.SOLD:
      return (
        payment === null &&
        totalMinor > 0 && (
          <Sentence>Paid outside Kataar, so give it back where it was paid.</Sentence>
        )
      );
    case ORDER_STATUS.REFUNDING:
      return (
        nothingSoldNote || (
          <Sentence>On its way back to the buyer. Banks usually take 5 to 7 working days.</Sentence>
        )
      );
    case ORDER_STATUS.REFUNDED:
      return nothingSoldNote;
    case ORDER_STATUS.CANCELLED:
      return (
        <Sentence>
          {totalMinor === 0
            ? 'The event is cancelled. The tickets were free, so there is no money to give back.'
            : 'The event is cancelled. This was paid outside Kataar, so give it back where it was paid.'}
        </Sentence>
      );
  }
};

const Sentence = ({ children }: { children: ReactNode }) => (
  <p className="max-w-xl text-lg leading-snug">{children}</p>
);
