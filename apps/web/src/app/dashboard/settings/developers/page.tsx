import type { Metadata } from 'next';
import { DevelopersPage } from '@/modules/settings/pages/developers-page';

export const metadata: Metadata = { title: 'Developers' };

export default function Page() {
  return <DevelopersPage />;
}
