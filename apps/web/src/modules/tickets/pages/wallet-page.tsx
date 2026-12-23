'use client';
import { Waiting } from '@/common/components/waiting';
import { TicketsBlank } from '@/modules/tickets/components/tickets-blank';
import { TicketsFrame, TicketsScreen } from '@/modules/tickets/components/tickets-screen';
import { useWallet } from '@/modules/tickets/hooks/use-wallet';

export function WalletPage({ storeSlug }: { storeSlug: string }) {
  const { tickets, error, reload } = useWallet(storeSlug);
  if (tickets) return <TicketsScreen storeSlug={storeSlug} tickets={tickets} />;
  return (
    <TicketsFrame>
      <Waiting what="your tickets" error={error} onRetry={reload} lead>
        <TicketsBlank />
      </Waiting>
    </TicketsFrame>
  );
}
