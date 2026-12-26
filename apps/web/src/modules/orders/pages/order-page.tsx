'use client';
import { PERMISSION, REFUND_STATUS } from '@kataar/shared';
import { BehindTheDemo } from '@/common/components/behind-the-demo';
import { Missing } from '@/common/components/missing';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { LoadError, LoadingOrError } from '@/common/components/waiting';
import { IS_DEMO } from '@/common/constants/demo';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { orderQuery } from '@/common/services/sales';
import type { OrderDetails } from '@/common/types/services';
import { AllOrdersLink } from '@/modules/orders/components/all-orders-link';
import { BlankOrder } from '@/modules/orders/components/blank-order';
import { OrderActions } from '@/modules/orders/components/order-actions';
import { OrderHeader } from '@/modules/orders/components/order-header';
import { OrderStatusNote } from '@/modules/orders/components/order-status-note';
import { OrderTicket } from '@/modules/orders/components/order-ticket';
import { PaymentPanel } from '@/modules/orders/components/payment-panel';
import { RefundsPanel } from '@/modules/orders/components/refunds-panel';
import { ORDER_COLUMNS } from '@/modules/orders/constants/order-looks';
import { getOrderPermissions } from '@/modules/orders/helpers/order-permissions';
import { useRefundRefusedToast } from '@/modules/orders/hooks/use-refund-refused-toast';
import { refundOrder, retryRefund } from '@/modules/orders/services/orders-api';

/** A refund settles within seconds or within days; the first is worth watching for. */
const PENDING_REFRESH_MS = 5_000;

const isRefundPending = (order: OrderDetails | null | undefined): boolean =>
  order?.refunds.some(({ status }) => status === REFUND_STATUS.PENDING) ?? false;

export const OrderPage = ({ orderId }: { orderId: string }) => {
  return useAccount().can(PERMISSION.ORDER_READ) ? (
    <LoadedOrder orderId={orderId} />
  ) : (
    <NoAccess to="orders" />
  );
};

const LoadedOrder = ({ orderId }: { orderId: string }) => {
  const { can } = useAccount();
  const {
    data: order,
    error: loadError,
    reload,
  } = useApiQuery(orderQuery(orderId), {
    refetchInterval: (latest) => isRefundPending(latest) && PENDING_REFRESH_MS,
  });
  useRefundRefusedToast(order, isRefundPending(order));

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
        <AllOrdersLink />
        <LoadingOrError what="this order" error={loadError} onRetry={reload} isMain>
          <BlankOrder />
        </LoadingOrError>
      </Page>
    );
  }
  const { canRefund, canRetry, canCancel } = getOrderPermissions(order, can);
  // Refused or lost on the way back, the order itself knows what happened
  const refundAndReload = () => refund(order).finally(reload);
  const retryAndReload = () => retryRefusedRefunds(order).finally(reload);
  return (
    <Page showId={order.event.id}>
      <AllOrdersLink />
      <div className={ORDER_COLUMNS}>
        <div className="contents lg:block">
          <OrderHeader order={order}>
            {loadError && <LoadError onRetry={reload}>{loadError}</LoadError>}
            <OrderStatusNote order={order} onRetryRefund={canRetry ? retryAndReload : null} />
            <OrderActions
              order={order}
              canRefund={canRefund}
              canCancel={canCancel}
              onRefund={refundAndReload}
              onCancelled={reload}
            />
          </OrderHeader>
          <div className="grid gap-14 max-lg:order-last lg:mt-16">
            <PaymentPanel order={order} />
            {order.refunds.length > 0 && <RefundsPanel refunds={order.refunds} />}
            {IS_DEMO && order.refunds.length > 0 && <BehindTheDemo />}
          </div>
        </div>
        {order.lines.length > 0 && <OrderTicket order={order} />}
      </div>
    </Page>
  );
};

const refund = async ({ checkoutId }: OrderDetails) => {
  if (checkoutId) {
    await refundOrder(checkoutId);
  }
};

const retryRefusedRefunds = ({ refunds }: OrderDetails) =>
  Promise.all(
    refunds
      .filter(({ status }) => status === REFUND_STATUS.FAILED)
      .map(({ id }) => retryRefund(id)),
  );
