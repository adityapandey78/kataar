'use client';
import { useState } from 'react';
import { LoadError, LoadingOrError } from '@/common/components/waiting';
import { BlankNextUp } from '@/modules/tickets/components/blank-next-up';
import { StoreTicketsScreen } from '@/modules/tickets/components/store-tickets-screen';
import { TicketsFrame } from '@/modules/tickets/components/tickets-frame';
import { useStoreTickets } from '@/modules/tickets/hooks/use-store-tickets';

export const StoreTicketsPage = ({ storeSlug }: { storeSlug: string }) => {
  const { tickets, error, reload } = useStoreTickets(storeSlug);
  // Only for how dates are written, so this device's clock will do
  const [now] = useState(() => Date.now());
  if (!tickets) {
    return (
      <TicketsFrame>
        <LoadingOrError what="your tickets" error={error} onRetry={reload} isMain>
          <BlankNextUp />
        </LoadingOrError>
      </TicketsFrame>
    );
  }
  return (
    <StoreTicketsScreen
      storeSlug={storeSlug}
      tickets={tickets}
      now={now}
      reloadError={error && <LoadError onRetry={reload}>{error}</LoadError>}
      onReturned={reload}
    />
  );
};
