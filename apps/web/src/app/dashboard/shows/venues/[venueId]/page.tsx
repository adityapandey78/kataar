import type { Metadata } from 'next';
import { VenuePage } from '@/modules/shows/pages/venue-page';

export const metadata: Metadata = { title: 'Venue' };

const Page = async ({ params }: { params: Promise<{ venueId: string }> }) => {
  return <VenuePage venueId={(await params).venueId} />;
};

export default Page;
