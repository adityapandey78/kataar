'use client';
import { useState } from 'react';
import { LoadError, Waiting } from '@/common/components/waiting';
import { TicketsBlank } from '@/modules/tickets/components/tickets-blank';
import { TicketsFrame, TicketsScreen } from '@/modules/tickets/components/tickets-screen';
import { useWallet } from '@/modules/tickets/hooks/use-wallet';

export const WalletPage = ({ storeSlug }: { storeSlug: string }) => {
  const { tickets, error, reload } = useWallet(storeSlug);
  const [now] = useState(() => Date.now()); // only for how dates are written, so this device's clock will do
  if (tickets) {
    return (
      <TicketsScreen
        storeSlug={storeSlug}
        tickets={tickets}
        now={now}
        outdated={error && <LoadError onRetry={reload}>{error}</LoadError>}
        onReturned={reload}
      />
    );
  }
  return (
    <TicketsFrame>
      <Waiting what="your tickets" error={error} onRetry={reload} lead>
        <TicketsBlank />
      </Waiting>
    </TicketsFrame>
  );
};
