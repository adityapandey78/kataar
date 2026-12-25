'use client';
import { useEffect, useRef } from 'react';
import { ORDER_STATUS, PERMISSION, REFUND_STATUS } from '@kataar/shared';
import { Missing } from '@/common/components/missing';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { LoadError, Waiting } from '@/common/components/waiting';
import { SIGN } from '@/common/constants/moods';
import { ROUTE } from '@/common/constants/routes';
import { toastFailed, withdraw } from '@/common/helpers/toast';
import { useAccount } from '@/common/hooks/use-account';
import { useAnswer } from '@/common/hooks/use-answer';
import { orderQuestion } from '@/common/services/sales';
import type { OrderDetails } from '@/common/types/services';
import { AllOrders, BlankOrder, OrderScreen } from '@/modules/orders/components/order-screen';
import { owedIn } from '@/modules/orders/helpers/says';
import { refundOrder, retryRefund } from '@/modules/orders/services/orders-api';

/** A refund settles within seconds or within days; the first is worth watching for. */
const SETTLING_MS = 5_000;
const isPending = (order: OrderDetails | null | undefined) =>
  order?.refunds.some(({ status }) => status === REFUND_STATUS.PENDING) ?? false;

export const OrderPage = ({ orderId }: { orderId: string }) => {
  return useAccount().can(PERMISSION.ORDER_READ) ? (
    <OneOrder orderId={orderId} />
  ) : (
    <NoAccess to="orders" />
  );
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
      toastFailed(`Refund refused: ${refused}`, { mark: SIGN.ALERT, about: waited });
    }
    if (pending) {
      withdraw(waited);
    }
    waited.current = pending;
  }, [pending, refused]);

  if (order === null) {
    return (
      <Page>
        <Missing what="order" href={ROUTE.ORDERS}>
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
      order.refunds
        .filter(({ status }) => status === REFUND_STATUS.FAILED)
        .map(({ id }) => retryRefund(id)),
    ).finally(reload);
  return (
    <OrderScreen
      order={order}
      mayRefund={
        can(PERMISSION.ORDER_REFUND) && order.status === ORDER_STATUS.SOLD && checkoutId !== null
      }
      mayCancel={
        order.status === ORDER_STATUS.SOLD &&
        checkoutId === null &&
        can(order.boxOffice ? PERMISSION.SALE_OPERATE : PERMISSION.ORDER_REFUND)
      }
      mayRetry={can(PERMISSION.ORDER_REFUND) && order.refundRefused}
      outdated={loadError && <LoadError onRetry={reload}>{loadError}</LoadError>}
      onRefund={refund}
      onRetry={retry}
      onCancelled={reload}
    />
  );
};
