import type { Metadata } from 'next';
import { VenuesPage } from '@/modules/shows/pages/venues-page';

export const metadata: Metadata = { title: 'Venues' };

const Page = () => {
  return <VenuesPage />;
};

export default Page;
