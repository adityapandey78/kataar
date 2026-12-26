import { placeLabel, sectionLabel, TicketCard } from '@/common/components/ticket';
import { TICKET_STOCK } from '@/common/constants/looks';
import { formatPrice } from '@/common/helpers/format';
import type { OrderDetails } from '@/common/types/services';

export const OrderTicket = ({
  order: { event, venue, lines, currency },
}: {
  order: OrderDetails;
}) => {
  const isCancelled = lines.every((line) => line.cancelled);
  return (
    <TicketCard
      event={{ ...event, venue }}
      stock={isCancelled ? TICKET_STOCK.CANCELLED : TICKET_STOCK.PRINTED}
    >
      <ul className="grid gap-4">
        {lines.map((line) => (
          <OrderLine key={line.id} line={line} currency={currency} />
        ))}
      </ul>
    </TicketCard>
  );
};

const OrderLine = ({
  line,
  currency,
}: {
  line: OrderDetails['lines'][number];
  currency: string;
}) => (
  <li className="flex items-end justify-between gap-4">
    <span className="min-w-0">
      <span className="block leading-tight font-semibold opacity-85">{sectionLabel(line)}</span>
      <span
        className={`display mt-1 block text-[1.625rem] ${line.cancelled ? 'line-through decoration-2' : ''}`}
      >
        {placeLabel(line)}
      </span>
    </span>
    <span className="grid shrink-0 justify-items-end gap-2">
      {line.cancelled && <span className="stamp stamp-in label px-2 py-1">Cancelled</span>}
      <span className="figures font-bold">{formatPrice(line.priceMinor, currency)}</span>
    </span>
  </li>
);
