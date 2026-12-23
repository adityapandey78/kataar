import type { Metadata } from 'next';
import { HomePage } from '@/modules/tickets/pages/home-page';

export const metadata: Metadata = { title: 'My tickets' };

export default function Page() {
  return <HomePage />;
}
