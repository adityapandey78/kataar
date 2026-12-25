import type { Metadata } from 'next';
import { CreatePage } from '@/modules/shows/pages/create-page';

export const metadata: Metadata = { title: 'Create event' };

const Page = () => {
  return <CreatePage />;
};

export default Page;
