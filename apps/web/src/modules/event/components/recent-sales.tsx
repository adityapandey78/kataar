import { PAID_BY, referenceOf } from '@kataar/shared';
import { CancelOrder } from '@/common/components/cancel-order';
import { Panel, Row, Rows } from '@/common/components/panel';
import { PrintTickets } from '@/common/components/print-tickets';
import { ActionLink } from '@/common/components/text-button';
import { ROUTE } from '@/common/constants/routes';
import { plural } from '@/common/helpers/format';
import { linesInWords } from '@/common/helpers/seat-text';
import { formatPayment } from '@/modules/event/helpers/box-office';
import type { CompletedSale } from '@/modules/event/types/pages';

export const RecentSales = ({
  eventId,
  sales,
  onCancelled,
}: {
  eventId: string;
  sales: CompletedSale[];
  onCancelled(saleId: string): void;
}) => (
  <Panel title="Just sold">
    <Rows>
      {sales.map((sale) => (
        <Row
          key={sale.id}
          title={`${referenceOf(sale.id)}, ${formatPayment(sale, sale.paidBy)}`}
          detail={
            sale.isCancelled
              ? 'Cancelled'
              : `${plural(sale.lines.length, 'ticket')}: ${linesInWords(sale.lines)}`
          }
          action={
            !sale.isCancelled && (
              <>
                <PrintTickets orderId={sale.id} reference={referenceOf(sale.id)} />
                <CancelOrder
                  order={{
                    ...sale,
                    reference: referenceOf(sale.id),
                    tickets: sale.lines.length,
                    totalMinor: sale.paidBy === PAID_BY.FREE ? 0 : sale.totalMinor,
                  }}
                  onDone={() => onCancelled(sale.id)}
                />
              </>
            )
          }
        />
      ))}
    </Rows>
    <ActionLink href={`${ROUTE.ORDERS}?eventId=${eventId}`} className="mt-3">
      All orders of this event
    </ActionLink>
  </Panel>
);
