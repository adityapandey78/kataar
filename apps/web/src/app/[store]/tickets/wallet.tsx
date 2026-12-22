'use client';
import { useEffect, useState } from 'react';
import { TicketsScreen } from '@/components/screens/tickets-screen';
import { authClient } from '@/lib/auth-client';
import { useWallet } from '@/lib/use-wallet';
import { PageStatus } from '../page-status';

export function Wallet({ storeSlug }: { storeSlug: string }) {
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
