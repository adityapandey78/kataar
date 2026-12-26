import { Loading as LoadingTicket } from '@/common/components/waiting';
import { BlankTicketScreen } from '@/modules/tickets/components/blank-ticket-screen';
import { TicketsFrame } from '@/modules/tickets/components/tickets-frame';

const Loading = () => {
  return (
    <TicketsFrame>
      <LoadingTicket what="your ticket" isMain>
        <BlankTicketScreen />
      </LoadingTicket>
    </TicketsFrame>
  );
};

export default Loading;
