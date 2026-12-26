'use client';
import { ButtonLink } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { LoadingOrError } from '@/common/components/waiting';
import { EMPTY_REASON, EMPTY_SIZE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { BlankTicketScreen } from '@/modules/tickets/components/blank-ticket-screen';
import { TicketScreen } from '@/modules/tickets/components/ticket-screen';
import { TicketsFrame } from '@/modules/tickets/components/tickets-frame';
import { useCurrentCode } from '@/modules/tickets/hooks/use-current-code';
import { useStoreTickets } from '@/modules/tickets/hooks/use-store-tickets';

export const TicketPage = ({ storeSlug, ticketId }: { storeSlug: string; ticketId: string }) => {
  const { tickets, email, isFetching, error, reload } = useStoreTickets(storeSlug);
  const ticket = tickets?.find(({ id }) => id === ticketId);
  const { now, isOver, code } = useCurrentCode(storeSlug, email, ticket);

  if (!tickets || !ticket) {
    const isMissing = tickets !== null && !isFetching && !error;
    return (
      <TicketsFrame>
        {isMissing ? (
          <NotYourTicket email={email} />
        ) : (
          <LoadingOrError what="your ticket" error={error} onRetry={reload} isMain>
            <BlankTicketScreen />
          </LoadingOrError>
        )}
      </TicketsFrame>
    );
  }
  return (
    <TicketScreen
      storeSlug={storeSlug}
      ticket={ticket}
      orderTickets={tickets.filter(({ bookingId }) => bookingId === ticket.bookingId)}
      now={now}
      isOver={isOver}
      code={code}
      onReturned={reload}
    />
  );
};

const NotYourTicket = ({ email }: { email: string | null }) => (
  <Empty
    as="h1"
    size={EMPTY_SIZE.PART}
    reason={EMPTY_REASON.NOT_ALLOWED}
    title="This ticket is not in your account"
    action={<ButtonLink href={ROUTE.MY_TICKETS}>All your tickets</ButtonLink>}
  >
    It may be under another email address. You are signed in as{' '}
    <strong className="break-words text-ink">{email}</strong>.
  </Empty>
);
