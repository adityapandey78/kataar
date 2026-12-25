import type { Metadata } from 'next';
import { DevelopersPage } from '@/modules/settings/pages/developers-page';

export const metadata: Metadata = { title: 'Developers' };

const Page = () => {
  return <DevelopersPage />;
};

export default Page;
