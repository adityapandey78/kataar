import type { Metadata } from 'next';
import { HomePage } from '@/modules/tickets/pages/home-page';

export const metadata: Metadata = { title: 'My tickets' };

const Page = () => {
  return <HomePage />;
};

export default Page;
