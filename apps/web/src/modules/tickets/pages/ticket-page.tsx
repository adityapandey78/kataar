'use client';
import { useMemo } from 'react';
import { TICKET_STATUS } from '@kataar/shared';
import { ButtonLink } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { Waiting } from '@/common/components/waiting';
import { EMPTY_REASON, EMPTY_SIZE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { qrPath } from '@/common/helpers/qr';
import { isOver } from '@/common/helpers/show-state';
import { useAnswer } from '@/common/hooks/use-answer';
import { secondsUntil, useServerTime } from '@/common/hooks/use-server-time';
import { BlankTicketScreen, TicketScreen } from '@/modules/tickets/components/ticket-screen';
import { TicketsFrame } from '@/modules/tickets/components/tickets-screen';
import { REFRESH_MS } from '@/modules/tickets/constants/timing';
import { useWallet } from '@/modules/tickets/hooks/use-wallet';
import { ticketCodesQuestion } from '@/modules/tickets/services/tickets-api';

export const TicketPage = ({ storeSlug, ticketId }: { storeSlug: string; ticketId: string }) => {
  const wallet = useWallet(storeSlug);
  const ticket = wallet.tickets?.find(({ id }) => id === ticketId);
  const { data: codes, error } = useAnswer(
    wallet.email !== null && ticket?.status === TICKET_STATUS.VALID
      ? ticketCodesQuestion(wallet.email, storeSlug, ticketId)
      : null,
    {
      every: (answer) =>
        ticket && answer && isOver(ticket.event, Date.now() + answer.offset) ? false : REFRESH_MS,
      unseen: true,
    },
  );
  const now = useServerTime(codes?.offset ?? 0);
  // A device whose clock is wrong must not take away a ticket that is good tonight
  const over = ticket !== undefined && Boolean(codes) && isOver(ticket.event, now);

  const shown = over
    ? undefined
    : codes?.codes.find(({ validUntil }) => Date.parse(validUntil) > now);
  const qr = useMemo(() => (shown ? qrPath(shown.code) : null), [shown]);

  if (!ticket) {
    return (
      <TicketsFrame>
        {wallet.tickets && !wallet.asking && !wallet.error ? (
          <Empty
            as="h1"
            size={EMPTY_SIZE.PART}
            line={EMPTY_REASON.NOT_ALLOWED}
            title="This ticket is not in your account"
            action={<ButtonLink href={ROUTE.MY_TICKETS}>All your tickets</ButtonLink>}
          >
            It may be under another email address. You are signed in as{' '}
            <strong className="break-words text-ink">{wallet.email}</strong>.
          </Empty>
        ) : (
          <Waiting what="your ticket" error={wallet.error} onRetry={wallet.reload} lead>
            <BlankTicketScreen />
          </Waiting>
        )}
      </TicketsFrame>
    );
  }
  return (
    <TicketScreen
      storeSlug={storeSlug}
      ticket={ticket}
      order={wallet.tickets!.filter(({ bookingId }) => bookingId === ticket.bookingId)}
      now={now}
      onReturned={wallet.reload}
      over={over}
      qr={qr}
      changesIn={shown ? secondsUntil(shown.validUntil, now) : 0}
      // With a working code on screen, a failed refresh is not worth worrying someone at the gate.
      error={qr ? null : error}
    />
  );
};
