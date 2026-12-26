'use client';
import { useEffect, useState } from 'react';
import { useMyTickets } from '@/common/hooks/use-my-tickets';
import { findTicketsAndHold } from '@/modules/event/helpers/own-tickets';

const EXPIRY_MARGIN_MS = 1_000;

export const useOwnTickets = (eventId: string, isRunning: boolean) => {
  const { data, error, reload } = useMyTickets(isRunning);
  const { hold = null, tickets = [] } = data ? findTicketsAndHold(eventId, data.mine) : {};
  const [holdRefusal, setHoldRefusal] = useState<string | null>(null);
  const [isRechecking, setIsRechecking] = useState(false);

  const recheck = async () => {
    setIsRechecking(true);
    await reload();
    setIsRechecking(false);
  };

  const expiresAt = hold?.expiresAt;
  const offset = data?.offset ?? 0;
  useEffect(() => {
    if (!expiresAt) {
      return;
    }
    const checkExpiredHold = () => {
      setHoldRefusal(null);
      void reload();
    };
    const timer = setTimeout(
      checkExpiredHold,
      Date.parse(expiresAt) - Date.now() - offset + EXPIRY_MARGIN_MS,
    );
    return () => clearTimeout(timer);
  }, [expiresAt, offset, reload]);

  return {
    hold,
    tickets,
    hasAnswer: Boolean(data || error),
    recheck,
    /** Also while the answer to a hold got lost and is looked up. */
    mayHoldTickets: isRechecking || hold !== null,
    holdRefusal,
    setHoldRefusal,
  };
};
