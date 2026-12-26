import type { ReactNode } from 'react';
import { BlankText } from '@/common/components/blank-text';
import { BlankSeat, SeatNumbers } from '@/common/components/ticket';
import type { Ticket } from '@/modules/tickets/types/tickets';

export const TicketPlace = ({
  ticket: { section, ticketType, seat },
  children,
}: {
  ticket: Pick<Ticket, 'section' | 'ticketType' | 'seat'>;
  children?: ReactNode;
}) => (
  <div className="flex items-end justify-between gap-5">
    <p className="min-w-0 pb-1 leading-tight font-semibold text-balance">
      {section}
      {ticketType !== section && <span className="block opacity-85">{ticketType}</span>}
      {children}
    </p>
    {seat && <SeatNumbers {...seat} />}
  </div>
);

export const BlankPlace = () => (
  <div className="flex items-end justify-between gap-5">
    <p className="min-w-0 pb-1 leading-tight font-semibold">
      <BlankText width="8ch" />
    </p>
    <BlankSeat />
  </div>
);
