import type { Metadata } from 'next';
import { NewVenuePage } from '@/modules/shows/pages/new-venue-page';

export const metadata: Metadata = { title: 'New venue' };

const Page = () => {
  return <NewVenuePage />;
};

export default Page;
