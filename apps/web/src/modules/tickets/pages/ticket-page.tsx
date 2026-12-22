'use client';
import { useEffect, useMemo, useState } from 'react';
import { PageStatus } from '@/common/components/page-status';
import { qrPath } from '@/common/helpers/qr';
import { clockOffset, secondsUntil, useServerTime } from '@/common/hooks/use-server-time';
import { messageOf } from '@/common/services/api';
import { TicketScreen } from '@/modules/tickets/components/ticket-screen';
import { REFRESH_MS } from '@/modules/tickets/constants';
import { useWallet } from '@/modules/tickets/hooks/use-wallet';
import { getTicketCodes } from '@/modules/tickets/services/tickets-api';
import type { TicketCode } from '@/modules/tickets/types';

export function TicketPage({ storeSlug, ticketId }: { storeSlug: string; ticketId: string }) {
  const wallet = useWallet(storeSlug);
  const ticket = wallet.tickets?.find(({ id }) => id === ticketId);
  const [codes, setCodes] = useState<TicketCode[]>([]);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const now = useServerTime(clockOffsetMs);
  const valid = ticket?.status === 'valid';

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
        (failure: unknown) => current && setError(messageOf(failure)),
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

  if (!ticket) return <PageStatus error={wallet.error ?? (wallet.tickets ? 'This ticket is not in your account.' : null)} />;
  return (
    <TicketScreen
      storeSlug={storeSlug}
      ticket={ticket}
      qr={qr}
      changesIn={shown ? secondsUntil(shown.validUntil, now) : 0}
      // With a working code on screen, a failed refresh is not worth worrying someone at the gate.
      error={qr ? null : error}
    />
  );
}
