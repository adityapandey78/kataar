'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ticket } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { placeLabel, sectionLabel } from '@/common/components/ticket';
import { eventDate, formatPrice } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { fetchOrder } from '@/common/services/sales';
import type { ActionMessages } from '@/common/types/helpers';
import type { OrderDetails } from '@/common/types/services';
import '@/common/components/print-tickets.css';

const PRINT_MESSAGES: ActionMessages = {
  success: 'Ready to print',
  failure: 'The tickets did not load',
  unknownOutcome: { text: 'The tickets did not load', reason: 'Press Print again.' },
};

/** Asks for the order afresh, so that a ticket that was cancelled meanwhile is never printed. */
export const PrintTickets = ({ orderId, reference }: { orderId: string; reference: string }) => {
  const { active } = useAccount();
  const { busy, run } = useAction();
  const [order, setOrder] = useState<OrderDetails | null>(null);
  useEffect(() => {
    if (order) {
      window.print();
    }
  }, [order]);
  return (
    <>
      <TextButton
        disabled={busy}
        aria-label={`Print the tickets of order ${reference}`}
        onClick={() => void run(() => fetchOrder(orderId).then(setOrder), PRINT_MESSAGES)}
      >
        <Ticket />
        Print
      </TextButton>
      {order && createPortal(<PaperTickets order={order} storeName={active.name} />, document.body)}
    </>
  );
};

/** One strip for each ticket. It carries no code: ours change every 30 seconds, and one that stands still would open the door for every copy. */
const PaperTickets = ({
  order: { event, venue, lines, reference, currency, totalMinor },
  storeName,
}: {
  order: OrderDetails;
  storeName: string;
}) => {
  const { weekday, day, month, year, time } = eventDate(event.startsAt, event.timezone);
  const validLines = lines.filter(({ cancelled }) => !cancelled);
  return (
    <div className="paper-tickets">
      {validLines.map((line, index) => (
        <section key={line.id} className="paper-ticket">
          <p>{storeName}</p>
          <h2>{event.name}</h2>
          <p>
            {weekday} {day} {month} {year}, {time}
            <br />
            {venue}
          </p>
          <p className="paper-place">
            {sectionLabel(line)}
            <br />
            {placeLabel(line)}
          </p>
          <p>
            {formatPrice(line.priceMinor, currency)}
            <span>
              {index + 1} of {validLines.length}
            </span>
          </p>
          <p className="paper-number">{reference}</p>
        </section>
      ))}
      {validLines.length > 1 && totalMinor > 0 && (
        <p>In all: {formatPrice(totalMinor, currency)}</p>
      )}
    </div>
  );
};
