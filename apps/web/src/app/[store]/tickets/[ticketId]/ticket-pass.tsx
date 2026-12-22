'use client';
import { useEffect, useMemo, useState } from 'react';
import { TicketScreen } from '@/components/screens/ticket-screen';
import { api, messageOf } from '@/lib/api';
import { qrPath } from '@/lib/qr';
import { clockOffset, secondsUntil, useServerTime } from '@/lib/server-clock';
import type { TicketCode, TicketCodes } from '@/lib/types';
import { useWallet } from '@/lib/use-wallet';
import { PageStatus } from '../../page-status';

/** Codes arrive five minutes at a time. Asking every minute keeps at least four in hand when signal is lost. */
const REFRESH_MS = 60_000;

export function TicketPass({ storeSlug, ticketId }: { storeSlug: string; ticketId: string }) {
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
      api<TicketCodes>('GET', `/v1/store/${storeSlug}/tickets/${ticketId}/codes`).then(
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
