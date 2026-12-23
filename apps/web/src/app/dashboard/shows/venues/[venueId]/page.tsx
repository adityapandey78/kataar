import type { Metadata } from 'next';
import { VenuePage } from '@/modules/shows/pages/venue-page';

export const metadata: Metadata = { title: 'Venue' };

export default async function Page({ params }: { params: Promise<{ venueId: string }> }) {
  return <VenuePage venueId={(await params).venueId} />;
}
