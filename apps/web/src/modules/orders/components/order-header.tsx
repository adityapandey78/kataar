'use client';
import type { ReactNode } from 'react';
import { CopyButton } from '@/common/components/copy-button';
import { formatPrice } from '@/common/helpers/format';
import { orderStatus } from '@/common/helpers/order-text';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import type { OrderDetails } from '@/common/types/services';
import { ORDER_TITLE_LOOK, ORDER_TOTAL_LOOK } from '@/modules/orders/constants/order-looks';

export const OrderHeader = ({ order, children }: { order: OrderDetails; children: ReactNode }) => {
  const { account } = useAccount();
  const { buyer, reference, createdAt, totalMinor, currency, refundRefused } = order;
  return (
    <header>
      <h1 className={ORDER_TITLE_LOOK}>{getTitle(order)}</h1>
      {buyer && (
        <p className="mt-4 flex flex-wrap items-center gap-x-5 text-lg">
          <span className="break-all">{buyer.email ?? 'No email'}</span>
          {buyer.email && <CopyButton value={buyer.email} label={`Copy email: ${buyer.email}`} />}
        </p>
      )}
      <p className="figures text-mute">
        {(!buyer || buyer.name) && `Order ${reference}, `}
        {formatWhen(createdAt, account.preferences)}
      </p>
      <p className="mt-8 flex flex-wrap items-end gap-x-5 lg:mt-12">
        <span className={`figures ${ORDER_TOTAL_LOOK}`}>{formatPrice(totalMinor, currency)}</span>
        <span className={`pb-[0.4em] text-xl font-bold ${refundRefused ? 'text-alert' : ''}`}>
          {orderStatus(order)}
        </span>
      </p>
      <div className="mt-6 grid gap-5">{children}</div>
    </header>
  );
};

const getTitle = ({ buyer, reference }: OrderDetails): string => {
  if (!buyer) {
    return 'Box office';
  }
  // An address is no name: in this size it breaks in the middle of a word
  return buyer.name || `Order ${reference}`;
};
