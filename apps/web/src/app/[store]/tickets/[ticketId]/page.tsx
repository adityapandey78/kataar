import type { Metadata } from 'next';
import { TicketPage } from '@/modules/tickets/pages/ticket-page';

export const metadata: Metadata = { title: 'Ticket' };

const Page = async ({ params }: { params: Promise<{ store: string; ticketId: string }> }) => {
  const { store, ticketId } = await params;
  return <TicketPage storeSlug={store} ticketId={ticketId} />;
};

export default Page;
