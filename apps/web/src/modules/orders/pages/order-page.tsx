'use client';
import { useEffect, useRef } from 'react';
import { Missing } from '@/common/components/missing';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { LoadError, Waiting } from '@/common/components/waiting';
import { toastFailed, withdraw } from '@/common/helpers/toast';
import { useAccount } from '@/common/hooks/use-account';
import { useAnswer } from '@/common/hooks/use-answer';
import { type OrderDetails, orderQuestion } from '@/common/services/sales';
import { AllOrders, BlankOrder, OrderScreen } from '@/modules/orders/components/order-screen';
import { owedIn } from '@/modules/orders/helpers/says';
import { refundOrder, retryRefund } from '@/modules/orders/services/orders-api';

/** A refund settles within seconds or within days; the first is worth watching for. */
const SETTLING_MS = 5_000;
const isPending = (order: OrderDetails | null | undefined) =>
  order?.refunds.some(({ status }) => status === 'pending') ?? false;

export const OrderPage = ({ orderId }: { orderId: string }) => {
  return useAccount().can('order.read') ? <OneOrder orderId={orderId} /> : <NoAccess to="orders" />;
};

const OneOrder = ({ orderId }: { orderId: string }) => {
  const { can } = useAccount();
  const {
    data: order,
    error: loadError,
    reload,
  } = useAnswer(orderQuestion(orderId), { every: (known) => isPending(known) && SETTLING_MS });
  const pending = isPending(order);

  // Accepted a moment ago and refused after all, while they were looking at another part of the page
  const waited = useRef(false);
  const refused = order?.refundRefused ? owedIn(order) : null;
  useEffect(() => {
    if (waited.current && !pending && refused) {
      toastFailed(`Refund refused: ${refused}`, { mark: 'alert', about: waited });
    }
    if (pending) {
      withdraw(waited);
    }
    waited.current = pending;
  }, [pending, refused]);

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
  const retry = () =>
    Promise.all(
      order.refunds.filter(({ status }) => status === 'failed').map(({ id }) => retryRefund(id)),
    ).finally(reload);
  return (
    <OrderScreen
      order={order}
      mayRefund={can('order.refund') && order.status === 'sold' && checkoutId !== null}
      mayCancel={
        order.status === 'sold' &&
        checkoutId === null &&
        can(order.boxOffice ? 'sale.operate' : 'order.refund')
      }
      mayRetry={can('order.refund') && order.refundRefused}
      outdated={loadError && <LoadError onRetry={reload}>{loadError}</LoadError>}
      onRefund={refund}
      onRetry={retry}
      onCancelled={reload}
    />
  );
};
