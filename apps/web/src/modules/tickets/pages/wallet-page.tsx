'use client';
import { useEffect, useState } from 'react';
import { PageStatus } from '@/common/components/page-status';
import { authClient } from '@/common/services/auth-client';
import { TicketsScreen } from '@/modules/tickets/components/tickets-screen';
import { useWallet } from '@/modules/tickets/hooks/use-wallet';

export function WalletPage({ storeSlug }: { storeSlug: string }) {
  const { tickets, error } = useWallet(storeSlug);
  const [offerPasskey, setOfferPasskey] = useState(false);
  const loaded = tickets !== null;

  useEffect(() => {
    if (!loaded || !('PublicKeyCredential' in window)) return;
    // An offer only: if this fails, nothing is offered.
    authClient.passkey.listUserPasskeys().then(({ data }) => setOfferPasskey(data?.length === 0), () => undefined);
  }, [loaded]);

  if (!tickets) return <PageStatus error={error} />;
  const addPasskey = async () => {
    const { error: refusal } = await authClient.passkey.addPasskey();
    if (!refusal) setOfferPasskey(false); // a cancelled prompt leaves the offer in place
  };
  return <TicketsScreen storeSlug={storeSlug} tickets={tickets} offerPasskey={offerPasskey} onAddPasskey={() => void addPasskey()} />;
}
