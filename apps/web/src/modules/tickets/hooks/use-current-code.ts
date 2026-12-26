'use client';
import { useMemo } from 'react';
import { MINUTE_MS, TICKET_STATUS } from '@kataar/shared';
import { qrPath } from '@/common/helpers/qr';
import { isEventOver } from '@/common/helpers/show-state';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { secondsUntil, useServerTime } from '@/common/hooks/use-server-time';
import { ticketCodesQuery } from '@/modules/tickets/services/tickets-api';
import type { CurrentCode } from '@/modules/tickets/types/hooks';
import type { Ticket } from '@/modules/tickets/types/tickets';

/** Codes arrive five minutes at a time. Asking every minute keeps at least four in hand when signal is lost. */
const CODES_REFRESH_MS = MINUTE_MS;

/** By the server's clock. */
export const useCurrentCode = (
  storeSlug: string,
  email: string | null,
  ticket: Ticket | undefined,
): { now: number; isOver: boolean; code: CurrentCode } => {
  const hasCodes = email !== null && ticket?.status === TICKET_STATUS.VALID;
  const { data: answer, error } = useApiQuery(
    hasCodes ? ticketCodesQuery(email, storeSlug, ticket.id) : null,
    {
      refetchInterval: (latest) => {
        const hasEnded =
          ticket && latest && isEventOver(ticket.event, Date.now() + latest.clockOffsetMs);
        return hasEnded ? false : CODES_REFRESH_MS;
      },
      refetchInBackground: true,
    },
  );
  const now = useServerTime(answer?.clockOffsetMs ?? 0);
  // Not before an answer: a device whose clock is wrong must not take away a ticket that is good tonight
  const isOver = Boolean(ticket && answer && isEventOver(ticket.event, now));

  const current = isOver
    ? undefined
    : answer?.codes.find(({ validUntil }) => Date.parse(validUntil) > now);
  const qr = useMemo(() => (current ? qrPath(current.code) : null), [current]);

  return {
    now,
    isOver,
    code: {
      qr,
      secondsLeft: current ? secondsUntil(current.validUntil, now) : 0,
      // With a working code on screen, a failed refresh is not worth worrying someone at the gate
      error: qr ? null : error,
    },
  };
};
