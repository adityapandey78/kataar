import type { Metadata } from 'next';
import { SellPage } from '@/modules/event/pages/sell-page';

export const metadata: Metadata = { title: 'Box office' };

export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  return <SellPage eventId={(await params).eventId} />;
}
