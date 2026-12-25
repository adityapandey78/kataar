'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ticket } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { placeOf, sectionOf } from '@/common/components/ticket';
import { eventDate, formatPrice } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { fetchOrder } from '@/common/services/sales';
import type { Says } from '@/common/types/helpers';
import type { OrderDetails } from '@/common/types/services';
import '@/common/components/print-tickets.css';

const SAYS: Says = {
  done: 'Ready to print',
  failed: 'The tickets did not load',
  unsure: { words: 'The tickets did not load', reason: 'Press Print again.' },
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
        onClick={() => void run(() => fetchOrder(orderId).then(setOrder), SAYS)}
      >
        <Ticket />
        Print
      </TextButton>
      {order && createPortal(<Paper order={order} store={active.name} />, document.body)}
    </>
  );
};

/** One strip for each ticket. It carries no code: ours change every 30 seconds, and one that stands still would open the door for every copy. */
const Paper = ({
  order: { event, venue, lines, reference, currency, totalMinor },
  store,
}: {
  order: OrderDetails;
  store: string;
}) => {
  const { weekday, day, month, year, time } = eventDate(event.startsAt, event.timezone);
  const valid = lines.filter(({ cancelled }) => !cancelled);
  return (
    <div className="paper-tickets">
      {valid.map((line, at) => (
        <section key={line.id} className="paper-ticket">
          <p>{store}</p>
          <h2>{event.name}</h2>
          <p>
            {weekday} {day} {month} {year}, {time}
            <br />
            {venue}
          </p>
          <p className="paper-place">
            {sectionOf(line)}
            <br />
            {placeOf(line)}
          </p>
          <p>
            {formatPrice(line.priceMinor, currency)}
            <span>
              {at + 1} of {valid.length}
            </span>
          </p>
          <p className="paper-number">{reference}</p>
        </section>
      ))}
      {valid.length > 1 && totalMinor > 0 && <p>In all: {formatPrice(totalMinor, currency)}</p>}
    </div>
  );
};
