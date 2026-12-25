import type { Metadata } from 'next';
import { ShowsPage } from '@/modules/shows/pages/shows-page';

export const metadata: Metadata = { title: 'Events' };

const Page = () => {
  return <ShowsPage />;
};

export default Page;
