import type { Metadata } from 'next';
import { ShowPage } from '@/modules/shows/pages/show-page';

export const metadata: Metadata = { title: 'Event' };

export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  return <ShowPage eventId={(await params).eventId} />;
}
