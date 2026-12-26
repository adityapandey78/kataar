import { Notice } from '@/common/components/notice';
import { ConfirmButton } from '@/common/components/text-button';
import { NOTICE_TONE } from '@/common/constants/looks';
import { SIGN } from '@/common/constants/moods';
import { formatMoney, plural } from '@/common/helpers/format';
import {
  findMovedOrders,
  movedText,
  returnConsequences,
} from '@/modules/tickets/helpers/moved-orders';
import { returnMessages } from '@/modules/tickets/helpers/ticket-messages';
import { returnOrder } from '@/modules/tickets/services/tickets-api';
import type { MovedNoticeProps } from '@/modules/tickets/types/components';
import type { MovedOrder } from '@/modules/tickets/types/helpers';

export const MovedNotice = ({ storeSlug, tickets, now, onReturned }: MovedNoticeProps) => {
  const orders = findMovedOrders(tickets, now);
  if (orders.length === 0) {
    return null;
  }
  const { event } = tickets[0]!;
  const returnableOrders = orders.filter(({ canReturn }) => canReturn);
  return (
    <Notice
      tone={NOTICE_TONE.CAREFUL}
      icon={SIGN.NOTE}
      title="This event was moved"
      action={
        returnableOrders.length > 0 && (
          <div className="flex flex-wrap gap-x-6">
            {returnableOrders.map((order) => (
              <ReturnButton
                key={order.bookingId}
                order={order}
                eventName={event.name}
                isOnlyOrder={returnableOrders.length === 1}
                onConfirm={() => returnOrder(storeSlug, order.bookingId).then(onReturned)}
              />
            ))}
          </div>
        )
      }
    >
      {movedText(event, orders)}
    </Notice>
  );
};

const ReturnButton = ({
  order: { ticketCount, paidMinor, currency },
  eventName,
  isOnlyOrder,
  onConfirm,
}: {
  order: MovedOrder;
  eventName: string;
  isOnlyOrder: boolean;
  onConfirm(): Promise<unknown>;
}) => {
  const refund = paidMinor > 0 ? formatMoney(paidMinor, currency) : null;
  const tickets = plural(ticketCount, 'ticket');
  return (
    <ConfirmButton
      label={`Give back ${tickets} for ${eventName}`}
      title={`Give back ${tickets}?`}
      body={returnConsequences(ticketCount, refund)}
      confirmLabel="Give back"
      cancelLabel={ticketCount === 1 ? 'Keep it' : 'Keep them'}
      danger
      onConfirm={onConfirm}
      messages={returnMessages(eventName, ticketCount, refund)}
    >
      {isOnlyOrder ? 'Give back' : `Give back ${tickets}`}
    </ConfirmButton>
  );
};
