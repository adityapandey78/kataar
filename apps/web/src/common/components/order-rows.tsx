'use client';
import Link from 'next/link';
import { Poster } from '@/common/components/poster';
import { formatPrice, plural } from '@/common/helpers/format';
import { buyerName, orderStatus } from '@/common/helpers/order-words';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import type { Order } from '@/common/services/sales';

/** Orders as people look for them: by buyer. `ofOneShow` leaves out the name that every row would repeat. */
export function OrderRows({ orders, ofOneShow = false }: { orders: Order[]; ofOneShow?: boolean }) {
  const { account } = useAccount();
  return (
    <ul className="divide-y divide-line border-y border-line">
      {orders.map((order) => {
        const { id, buyer, event, tickets, totalMinor, currency, createdAt } = order;
        return (
          <li key={id}>
            <Link href={`/dashboard/orders/${id}`} className="row-link grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-0.5 py-3.5 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_6rem_7.5rem_10.5rem]">
              <span className="min-w-0">
                <span className="block truncate text-[1.0625rem] font-bold">{buyerName(buyer)}</span>
                {buyer?.name && <span className="block truncate text-mute max-md:hidden">{buyer.email}</span>}
              </span>
              <span className="flex min-w-0 items-center gap-3 max-md:order-3 max-md:col-span-2">
                {!ofOneShow && <Poster seed={event.id} strip className="size-10 shrink-0 max-md:size-6" />}
                <span className="min-w-0">
                  {!ofOneShow && <span className="truncate font-semibold max-md:after:content-[',_'] md:block">{event.name}</span>}
                  <span className="text-mute">{tickets === 0 ? 'Nothing sold' : plural(tickets, 'ticket')}</span>
                </span>
              </span>
              <span className="figures text-right font-bold">{formatPrice(totalMinor, currency)}</span>
              <span className={`max-md:order-4 ${statusLook(order)}`}>{orderStatus(order)}</span>
              <span className="figures text-right text-mute max-md:order-5">{formatWhen(createdAt, account.preferences)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function statusLook({ status, refundRefused }: Order): string {
  if (refundRefused) return 'font-bold text-alert';
  return status === 'sold' ? 'font-semibold' : 'text-mute';
}
