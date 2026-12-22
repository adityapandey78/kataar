import type { Metadata } from 'next';
import { Wallet } from './wallet';

export const metadata: Metadata = { title: 'Your tickets' };

export default async function TicketsPage({ params }: { params: Promise<{ store: string }> }) {
  return <Wallet storeSlug={(await params).store} />;
}
