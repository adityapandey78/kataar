import Link from 'next/link';
import { TICKET_STATUS } from '@kataar/shared';
import { Code } from '@/common/components/icons';
import { Poster } from '@/common/components/poster';
import { placeLabel, sectionLabel, ticketColours } from '@/common/components/ticket';
import { TICKET_STOCK } from '@/common/constants/looks';
import type { Ticket } from '@/modules/tickets/types/tickets';

export const TicketStubs = ({
  storeSlug,
  tickets,
  isPast = false,
}: {
  storeSlug: string;
  tickets: Ticket[];
  isPast?: boolean;
}) => (
  <ul className="grid gap-3">
    {tickets.map((ticket) => (
      <li key={ticket.id}>
        <TicketStub href={`/${storeSlug}/tickets/${ticket.id}`} ticket={ticket} isPast={isPast} />
      </li>
    ))}
  </ul>
);

const TicketStub = ({
  href,
  ticket,
  isPast,
}: {
  href: string;
  ticket: Ticket;
  isPast: boolean;
}) => {
  const isCancelled = ticket.status === TICKET_STATUS.CANCELLED;
  const isUsable = !isCancelled && !isPast;
  return (
    <Link
      href={href}
      className="stub-link block"
      style={ticketColours(
        ticket.event.id,
        isUsable ? TICKET_STOCK.PRINTED : TICKET_STOCK.CANCELLED,
      )}
    >
      <span className="stub">
        <Poster
          strip
          seed={ticket.event.id}
          className={`!rounded-none !shadow-none ${isUsable ? '' : 'grayscale'}`}
        />
        <span className="flex min-w-0 items-center justify-between gap-3 py-5 pr-5 pl-6">
          <StubPlace ticket={ticket} isCancelled={isCancelled} />
          {isCancelled && <span className="stamp label shrink-0 px-2 py-1">Cancelled</span>}
          {isUsable && (
            <span className="flex shrink-0 items-center gap-2 font-bold underline decoration-2 underline-offset-4 max-lg:sr-only">
              <Code />
              Show code
            </span>
          )}
        </span>
      </span>
    </Link>
  );
};

const StubPlace = ({ ticket, isCancelled }: { ticket: Ticket; isCancelled: boolean }) => (
  <span className="min-w-0">
    <span className="block text-[0.9375rem] leading-tight font-semibold">
      {ticket.seat ? sectionLabel(ticket) : ticket.ticketType}
    </span>
    <span
      className={`display mt-1.5 block text-[1.75rem] lg:text-4xl ${isCancelled ? 'line-through decoration-2' : ''}`}
    >
      {ticket.seat ? placeLabel(ticket) : ticket.section}
    </span>
  </span>
);
