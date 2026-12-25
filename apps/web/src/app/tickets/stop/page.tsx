import type { Metadata } from 'next';
import { StopPage } from '@/modules/tickets/pages/stop-page';

export const metadata: Metadata = { title: 'Stop these mails' };

export default function Page() {
  return <StopPage />;
}
