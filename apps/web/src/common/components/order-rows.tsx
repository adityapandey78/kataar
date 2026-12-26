'use client';
import Link from 'next/link';
import { ORDER_STATUS } from '@kataar/shared';
import { BlankText } from '@/common/components/blank-text';
import { Alert, Info, Return, Ticket } from '@/common/components/icons';
import { NothingYet } from '@/common/components/panel';
import { BlankPoster, Poster } from '@/common/components/poster';
import { ROUTE } from '@/common/constants/routes';
import { formatPrice, plural } from '@/common/helpers/format';
import { buyerName, orderStatus } from '@/common/helpers/order-text';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import type { Order } from '@/common/types/services';

const ROW_GRID =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-0.5 py-3.5 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_6rem_10.25rem_10.5rem]';

export const OrderRows = ({
  orders,
  ofOneShow = false,
}: {
  orders: Order[];
  ofOneShow?: boolean;
}) => (
  <ul className="divide-y divide-line border-y border-line">
    {orders.map((order) => (
      <li key={order.id}>
        <OrderRow order={order} ofOneShow={ofOneShow} />
      </li>
    ))}
  </ul>
);

const OrderRow = ({ order, ofOneShow }: { order: Order; ofOneShow: boolean }) => {
  const { account } = useAccount();
  const { id, buyer, event, tickets, totalMinor, currency, createdAt } = order;
  return (
    <Link href={`${ROUTE.ORDERS}/${id}`} className={`row-link ${ROW_GRID}`}>
      <span className="min-w-0">
        <span className="block truncate text-[1.0625rem] font-bold">{buyerName(buyer)}</span>
        {buyer?.name && (
          <span className="block truncate text-mute max-md:hidden">{buyer.email}</span>
        )}
      </span>
      <span className="flex min-w-0 items-center gap-3 max-md:order-3 max-md:col-span-2">
        {!ofOneShow && <Poster seed={event.id} strip className="size-10 shrink-0 max-md:size-6" />}
        <span className="min-w-0">
          {!ofOneShow && (
            <span className="truncate font-semibold max-md:after:content-[',_'] md:block">
              {event.name}
            </span>
          )}
          <span className="text-mute">
            {tickets === 0 ? 'Nothing sold' : plural(tickets, 'ticket')}
            {event.cancelled && !ofOneShow && ', event cancelled'}
          </span>
        </span>
      </span>
      <span className="figures text-right font-bold">{formatPrice(totalMinor, currency)}</span>
      <span className={`flex items-center gap-2 max-md:order-4 ${statusClasses(order)}`}>
        <StatusIcon order={order} />
        {orderStatus(order)}
      </span>
      <span className="figures text-right text-mute max-md:order-5">
        {formatWhen(createdAt, account.preferences)}
      </span>
    </Link>
  );
};

const StatusIcon = ({ order: { status, refundRefused } }: { order: Order }) => {
  if (refundRefused) {
    return <Alert className="size-4" />;
  }
  switch (status) {
    case ORDER_STATUS.SOLD:
      return <Ticket className="size-4" />;
    case ORDER_STATUS.REFUNDING:
      return <Return className="size-4" />;
    case ORDER_STATUS.REFUNDED:
    case ORDER_STATUS.CANCELLED:
      return <Info className="size-4" />;
  }
};

const statusClasses = ({ status, refundRefused }: Order): string => {
  if (refundRefused) {
    return 'font-bold text-alert';
  }
  return status === ORDER_STATUS.SOLD ? 'font-semibold' : 'text-mute';
};

const BLANK_WIDTHS = [
  ['12ch', '17ch'],
  ['19ch', '14ch'],
  ['9ch', '20ch'],
  ['15ch', '11ch'],
] as const;

export const BlankOrderRows = ({
  rows,
  ofOneShow = false,
}: {
  rows: number;
  ofOneShow?: boolean;
}) => (
  <ul className="divide-y divide-line border-y border-line">
    {Array.from({ length: rows }, (_, row) => {
      const [buyerWidth, eventWidth] = BLANK_WIDTHS[row % BLANK_WIDTHS.length]!;
      return (
        <li key={row} className={ROW_GRID}>
          <span className="min-w-0">
            <span className="block text-[1.0625rem] font-bold">
              <BlankText width={buyerWidth} />
            </span>
            <span className="block text-mute max-md:hidden">
              <BlankText width="22ch" />
            </span>
          </span>
          <span className="flex min-w-0 items-center gap-3 max-md:order-3 max-md:col-span-2">
            {!ofOneShow && <BlankPoster bare className="size-10 shrink-0 max-md:size-6" />}
            <span className="min-w-0 grow">
              {!ofOneShow && (
                <span className="font-semibold md:block">
                  <BlankText width={eventWidth} />
                </span>
              )}
              <span className={`text-mute ${ofOneShow ? '' : 'max-md:hidden'}`}>
                <BlankText width="8ch" />
              </span>
            </span>
          </span>
          <span className="text-right font-bold">
            <BlankText width="6ch" />
          </span>
          <span className="max-md:order-4">
            <BlankText width="5ch" />
          </span>
          <span className="text-right max-md:order-5">
            <BlankText width="14ch" />
          </span>
        </li>
      );
    })}
  </ul>
);

export const NoOrdersYet = () => (
  <NothingYet title="No orders yet">The first one shows up here when a ticket is sold.</NothingYet>
);
