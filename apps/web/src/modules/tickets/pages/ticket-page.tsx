'use client';
import { useEffect, useMemo, useState } from 'react';
import { ButtonLink } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { Waiting } from '@/common/components/waiting';
import { qrPath } from '@/common/helpers/qr';
import { isOver } from '@/common/helpers/show-state';
import { clockOffset, secondsUntil, useServerTime } from '@/common/hooks/use-server-time';
import { isUnanswered, messageOf } from '@/common/services/api';
import { BlankTicketScreen, TicketScreen } from '@/modules/tickets/components/ticket-screen';
import { TicketsFrame } from '@/modules/tickets/components/tickets-screen';
import { REFRESH_MS } from '@/modules/tickets/constants';
import { useWallet } from '@/modules/tickets/hooks/use-wallet';
import { getTicketCodes } from '@/modules/tickets/services/tickets-api';
import type { TicketCode } from '@/modules/tickets/types';

const NO_SIGNAL = 'Your ticket is still valid, only its code did not load. Go where your phone has signal. This page tries again every minute.';

export function TicketPage({ storeSlug, ticketId }: { storeSlug: string; ticketId: string }) {
  const wallet = useWallet(storeSlug);
  const ticket = wallet.tickets?.find(({ id }) => id === ticketId);
  const [codes, setCodes] = useState<TicketCode[]>([]);
  const [clockOffsetMs, setClockOffsetMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = useServerTime(clockOffsetMs ?? 0);
  // A device whose clock is wrong must not take away a ticket that is good tonight
  const over = ticket !== undefined && clockOffsetMs !== null && isOver(ticket.event, now);
  const valid = ticket?.status === 'valid' && !over;

  useEffect(() => {
    if (!valid) return;
    let current = true;
    const load = () =>
      getTicketCodes(storeSlug, ticketId).then(
        (answer) => {
          if (!current) return;
          setClockOffsetMs(clockOffset(answer.now));
          setCodes(answer.codes);
          setError(null);
        },
        (failure: unknown) => current && setError(isUnanswered(failure) ? NO_SIGNAL : messageOf(failure)),
      );
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [valid, storeSlug, ticketId]);

  const shown = codes.find(({ validUntil }) => Date.parse(validUntil) > now);
  const qr = useMemo(() => (shown ? qrPath(shown.code) : null), [shown]);

  if (!ticket) {
    return (
      <TicketsFrame>
        {wallet.tickets ? (
          <Empty
            as="h1"
            size="part"
            line="rope"
            title="This ticket is not in your account"
            action={<ButtonLink href="/tickets">All your tickets</ButtonLink>}
          >
            It may be under another email address. You are signed in as <strong className="break-words text-ink">{wallet.email}</strong>.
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
}
