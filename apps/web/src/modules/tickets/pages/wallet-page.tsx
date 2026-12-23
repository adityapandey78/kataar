'use client';
import { PageStatus } from '@/common/components/page-status';
import { TicketsScreen } from '@/modules/tickets/components/tickets-screen';
import { useWallet } from '@/modules/tickets/hooks/use-wallet';

export function WalletPage({ storeSlug }: { storeSlug: string }) {
  const { tickets, error } = useWallet(storeSlug);
  if (!tickets) return <PageStatus error={error} />;
  return <TicketsScreen storeSlug={storeSlug} tickets={tickets} />;
}
