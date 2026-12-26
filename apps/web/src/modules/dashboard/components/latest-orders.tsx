import { BlankOrderRows, NoOrdersYet, OrderRows } from '@/common/components/order-rows';
import { Panel } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { Loading } from '@/common/components/waiting';
import { ROUTE } from '@/common/constants/routes';
import { firstSaleNews } from '@/common/helpers/order-text';
import type { Order } from '@/common/types/services';

export const LatestOrders = ({ orders }: { orders: Order[] | undefined }) => (
  <Panel title="Latest orders" aside={<ActionLink href={ROUTE.ORDERS}>All orders</ActionLink>}>
    {orders ? (
      <LoadedOrders orders={orders} />
    ) : (
      <Loading what="your latest orders">
        <BlankOrderRows rows={3} />
      </Loading>
    )}
  </Panel>
);

const LoadedOrders = ({ orders }: { orders: Order[] }) => {
  if (orders.length === 0) {
    return <NoOrdersYet />;
  }
  const firstSale = firstSaleNews(orders);
  return (
    <>
      {firstSale && <p className="mb-4 text-lg">Your {firstSale}. Somebody is coming.</p>}
      <OrderRows orders={orders} />
    </>
  );
};
