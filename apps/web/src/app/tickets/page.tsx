import type { Metadata } from 'next';
import { MyTicketsPage } from '@/modules/tickets/pages/my-tickets-page';

export const metadata: Metadata = { title: 'My tickets' };

const Page = () => {
  return <MyTicketsPage />;
};

export default Page;
