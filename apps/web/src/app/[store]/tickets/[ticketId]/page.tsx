import type { Metadata } from 'next';
import { TicketPass } from './ticket-pass';

export const metadata: Metadata = { title: 'Ticket' };

export default async function TicketPage({ params }: { params: Promise<{ store: string; ticketId: string }> }) {
  const { store, ticketId } = await params;
  return <TicketPass storeSlug={store} ticketId={ticketId} />;
}
