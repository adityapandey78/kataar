import type { Metadata } from 'next';
import { ShowsPage } from '@/modules/shows/pages/shows-page';

export const metadata: Metadata = { title: 'Events' };

export default function Page() {
  return <ShowsPage />;
}
