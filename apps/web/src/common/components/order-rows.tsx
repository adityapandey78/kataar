'use client';
import Link from 'next/link';
import { ORDER_STATUS } from '@kataar/shared';
import { Alert, Info, Return, Ticket } from '@/common/components/icons';
import { NothingYet } from '@/common/components/panel';
import { BlankPoster, Poster } from '@/common/components/poster';
import { Strokes } from '@/common/components/strokes';
import { ROUTE } from '@/common/constants/routes';
import { formatPrice, plural } from '@/common/helpers/format';
import { buyerName, orderStatus } from '@/common/helpers/order-words';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import type { Order } from '@/common/types/services';

const LINE =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-0.5 py-3.5 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_6rem_10.25rem_10.5rem]';

/** Orders as people look for them: by buyer. `ofOneShow` leaves out the name that every row would repeat. */
export const OrderRows = ({
  orders,
  ofOneShow = false,
}: {
  orders: Order[];
  ofOneShow?: boolean;
}) => {
  const { account } = useAccount();
  return (
    <ul className="divide-y divide-line border-y border-line">
      {orders.map((order) => {
        const { id, buyer, event, tickets, totalMinor, currency, createdAt } = order;
        return (
          <li key={id}>
            <Link href={`${ROUTE.ORDERS}/${id}`} className={`row-link ${LINE}`}>
              <span className="min-w-0">
                <span className="block truncate text-[1.0625rem] font-bold">
                  {buyerName(buyer)}
                </span>
                {buyer?.name && (
                  <span className="block truncate text-mute max-md:hidden">{buyer.email}</span>
                )}
              </span>
              <span className="flex min-w-0 items-center gap-3 max-md:order-3 max-md:col-span-2">
                {!ofOneShow && (
                  <Poster seed={event.id} strip className="size-10 shrink-0 max-md:size-6" />
                )}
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
              <span className="figures text-right font-bold">
                {formatPrice(totalMinor, currency)}
              </span>
              <span className={`flex items-center gap-2 max-md:order-4 ${statusLook(order)}`}>
                <Status order={order} />
                {orderStatus(order)}
              </span>
              <span className="figures text-right text-mute max-md:order-5">
                {formatWhen(createdAt, account.preferences)}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
};

const WIDTHS = [
  ['12ch', '17ch'],
  ['19ch', '14ch'],
  ['9ch', '20ch'],
  ['15ch', '11ch'],
] as const;

export const OrderRowsBlank = ({
  rows,
  ofOneShow = false,
}: {
  rows: number;
  ofOneShow?: boolean;
}) => (
  <ul className="divide-y divide-line border-y border-line">
    {Array.from({ length: rows }, (_, row) => {
      const [buyer, event] = WIDTHS[row % WIDTHS.length]!;
      return (
        <li key={row} className={LINE}>
          <span className="min-w-0">
            <span className="block text-[1.0625rem] font-bold">
              <Strokes w={buyer} />
            </span>
            <span className="block text-mute max-md:hidden">
              <Strokes w="22ch" />
            </span>
          </span>
          <span className="flex min-w-0 items-center gap-3 max-md:order-3 max-md:col-span-2">
            {!ofOneShow && <BlankPoster bare className="size-10 shrink-0 max-md:size-6" />}
            <span className="min-w-0 grow">
              {!ofOneShow && (
                <span className="font-semibold md:block">
                  <Strokes w={event} />
                </span>
              )}
              <span className={`text-mute ${ofOneShow ? '' : 'max-md:hidden'}`}>
                <Strokes w="8ch" />
              </span>
            </span>
          </span>
          <span className="text-right font-bold">
            <Strokes w="6ch" />
          </span>
          <span className="max-md:order-4">
            <Strokes w="5ch" />
          </span>
          <span className="text-right max-md:order-5">
            <Strokes w="14ch" />
          </span>
        </li>
      );
    })}
  </ul>
);

export const NoOrdersYet = () => (
  <NothingYet title="No orders yet">The first one shows up here when a ticket is sold.</NothingYet>
);

const Status = ({ order: { status, refundRefused } }: { order: Order }) => {
  const look = 'size-4';
  if (refundRefused) {
    return <Alert className={look} />;
  }
  switch (status) {
    case ORDER_STATUS.SOLD:
      return <Ticket className={look} />;
    case ORDER_STATUS.REFUNDING:
      return <Return className={look} />;
    case ORDER_STATUS.REFUNDED:
    case ORDER_STATUS.CANCELLED:
      return <Info className={look} />;
  }
};

const statusLook = ({ status, refundRefused }: Order): string => {
  if (refundRefused) {
    return 'font-bold text-alert';
  }
  return status === ORDER_STATUS.SOLD ? 'font-semibold' : 'text-mute';
};
