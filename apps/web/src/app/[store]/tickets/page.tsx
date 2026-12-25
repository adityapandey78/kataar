import type { Metadata } from 'next';
import { WalletPage } from '@/modules/tickets/pages/wallet-page';

export const metadata: Metadata = { title: 'Your tickets' };

const Page = async ({ params }: { params: Promise<{ store: string }> }) => {
  return <WalletPage storeSlug={(await params).store} />;
};

export default Page;
