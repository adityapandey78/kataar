import type { Metadata } from 'next';
import { StopMailsPage } from '@/modules/tickets/pages/stop-mails-page';

export const metadata: Metadata = { title: 'Stop these mails' };

const Page = () => {
  return <StopMailsPage />;
};

export default Page;
