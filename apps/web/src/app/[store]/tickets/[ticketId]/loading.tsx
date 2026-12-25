import { Loading as Waiting } from '@/common/components/waiting';
import { BlankTicketScreen } from '@/modules/tickets/components/ticket-screen';
import { TicketsFrame } from '@/modules/tickets/components/tickets-screen';

const Loading = () => {
  return (
    <TicketsFrame>
      <Waiting what="your ticket" lead>
        <BlankTicketScreen />
      </Waiting>
    </TicketsFrame>
  );
};

export default Loading;
