'use client';
import { ORDER_STATUS } from '@kataar/shared';
import { CancelOrder } from '@/common/components/cancel-order';
import { Return } from '@/common/components/icons';
import { PrintTickets } from '@/common/components/print-tickets';
import { ConfirmButton } from '@/common/components/text-button';
import { formatPrice, plural } from '@/common/helpers/format';
import type { OrderDetails } from '@/common/types/services';
import { refundMessages, whoIsBuyer } from '@/modules/orders/helpers/order-messages';
import type { OrderActionsProps } from '@/modules/orders/types/components';

export const OrderActions = ({
  order,
  canRefund,
  canCancel,
  onRefund,
  onCancelled,
}: OrderActionsProps) => {
  const { boxOffice, status, id, reference } = order;
  return (
    <>
      {canRefund && (
        <div>
          <RefundButton order={order} onRefund={onRefund} />
        </div>
      )}
      {(canCancel || boxOffice) && status === ORDER_STATUS.SOLD && (
        <div className="flex flex-wrap items-center gap-x-6">
          {canCancel && <CancelOrder order={order} raised onDone={onCancelled} />}
          {boxOffice && <PrintTickets orderId={id} reference={reference} />}
        </div>
      )}
    </>
  );
};

const RefundButton = ({ order, onRefund }: Pick<OrderActionsProps, 'order' | 'onRefund'>) => {
  const { totalMinor, bookingFeeMinor, currency, tickets } = order;
  // A buyer gets back all that they paid
  const money = formatPrice(totalMinor + bookingFeeMinor, currency);
  const buyer = whoIsBuyer(order);
  const feeNote = bookingFeeMinor > 0 ? ', booking fee included' : '';
  return (
    <ConfirmButton
      raised
      danger
      icon={<Return />}
      title={`Refund ${money}?`}
      body={`It goes back to ${buyer}${feeNote}. ${ticketsStopWorking(tickets)} This cannot be undone.`}
      cancelLabel="Keep the order"
      onConfirm={onRefund}
      messages={refundMessages({ money, buyer, tickets })}
    >
      {`Refund ${money}`}
    </ConfirmButton>
  );
};

const ticketsStopWorking = (tickets: OrderDetails['tickets']): string =>
  tickets === 1
    ? '1 ticket stops working at once and the place goes back on sale.'
    : `${plural(tickets, 'ticket')} stop working at once and the places go back on sale.`;
