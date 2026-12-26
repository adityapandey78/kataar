import type { Metadata } from 'next';
import { StoreTicketsPage } from '@/modules/tickets/pages/store-tickets-page';

export const metadata: Metadata = { title: 'Your tickets' };

const Page = async ({ params }: { params: Promise<{ store: string }> }) => {
  return <StoreTicketsPage storeSlug={(await params).store} />;
};

export default Page;
