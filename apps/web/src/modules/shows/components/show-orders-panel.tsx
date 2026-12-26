import { BlankOrderRows, NoOrdersYet, OrderRows } from '@/common/components/order-rows';
import { Panel } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { LoadingOrError } from '@/common/components/waiting';
import { ROUTE } from '@/common/constants/routes';
import { firstSaleNews } from '@/common/helpers/order-text';
import type { QueryResult } from '@/common/types/hooks';
import type { Orders } from '@/common/types/services';

export const ShowOrdersPanel = ({
  eventId,
  data,
  error,
  reload,
}: { eventId: string } & Pick<QueryResult<Orders | null>, 'data' | 'error' | 'reload'>) => {
  const firstSale = data && firstSaleNews(data.orders);
  return (
    <Panel
      title="Orders"
      aside={
        <ActionLink href={`${ROUTE.ORDERS}?eventId=${eventId}`}>
          All orders for this event
        </ActionLink>
      }
    >
      {(error || !data) && (
        <LoadingOrError what="the orders" error={error} onRetry={reload}>
          <BlankOrderRows ofOneShow rows={3} />
        </LoadingOrError>
      )}
      {firstSale && <p className="mb-4 text-lg">The {firstSale}.</p>}
      {data?.orders.length === 0 && <NoOrdersYet />}
      {data && data.orders.length > 0 && <OrderRows ofOneShow orders={data.orders} />}
    </Panel>
  );
};
