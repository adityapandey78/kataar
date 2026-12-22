import type { Metadata } from 'next';
import { WalletPage } from '@/modules/tickets/pages/wallet-page';

export const metadata: Metadata = { title: 'Your tickets' };

export default async function Page({ params }: { params: Promise<{ store: string }> }) {
  return <WalletPage storeSlug={(await params).store} />;
}
