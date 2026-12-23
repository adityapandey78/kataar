import type { Metadata } from 'next';
import { NewVenuePage } from '@/modules/shows/pages/new-venue-page';

export const metadata: Metadata = { title: 'New venue' };

export default function Page() {
  return <NewVenuePage />;
}
