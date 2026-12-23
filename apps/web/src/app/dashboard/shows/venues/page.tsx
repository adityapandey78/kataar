import type { Metadata } from 'next';
import { VenuesPage } from '@/modules/shows/pages/venues-page';

export const metadata: Metadata = { title: 'Venues' };

export default function Page() {
  return <VenuesPage />;
}
