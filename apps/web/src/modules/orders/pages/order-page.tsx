'use client';
import { useCallback } from 'react';
import { Missing } from '@/common/components/missing';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { LoadError, Waiting } from '@/common/components/waiting';
import { useAccount } from '@/common/hooks/use-account';
import { useLoaded } from '@/common/hooks/use-loaded';
import { useRefresh } from '@/common/hooks/use-refresh';
import { orNull } from '@/common/services/api';
import { fetchOrder } from '@/common/services/sales';
import { AllOrders, BlankOrder, OrderScreen } from '@/modules/orders/components/order-screen';
import { refundOrder, retryRefund } from '@/modules/orders/services/orders-api';

/** A refund settles within seconds or within days; the first is worth watching for. */
const SETTLING_MS = 5_000;

export function OrderPage({ orderId }: { orderId: string }) {
  return useAccount().can('order.read') ? <OneOrder orderId={orderId} /> : <NoAccess to="orders" />;
}

function OneOrder({ orderId }: { orderId: string }) {
  const { can } = useAccount();
  const { data: order, error: loadError, reload } = useLoaded(useCallback(() => orNull(fetchOrder(orderId)), [orderId]));
  useRefresh(reload, { every: SETTLING_MS, running: order?.refunds.some(({ status }) => status === 'pending') ?? false });

  if (order === null) {
    return (
      <Page>
        <Missing what="order" href="/dashboard/orders">
          All orders
        </Missing>
      </Page>
    );
  }
  if (!order) {
    return (
      <Page>
        <AllOrders />
        <Waiting what="this order" error={loadError} onRetry={reload} lead>
          <BlankOrder />
        </Waiting>
      </Page>
    );
  }

  const { checkoutId } = order;
  // Refused or lost on the way back, the order itself knows what happened
  const refund = () => (checkoutId ? refundOrder(checkoutId).finally(reload) : Promise.resolve());
  const retry = () => Promise.all(order.refunds.filter(({ status }) => status === 'failed').map(({ id }) => retryRefund(id))).finally(reload);
  return (
    <OrderScreen
      order={order}
      mayRefund={can('order.refund') && order.status === 'sold' && checkoutId !== null}
      mayRetry={can('order.refund') && order.refundRefused}
      outdated={loadError && <LoadError onRetry={reload}>{loadError}</LoadError>}
      onRefund={refund}
      onRetry={retry}
    />
  );
}
