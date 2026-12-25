import type { Metadata } from 'next';
import { SecurityPage } from '@/modules/settings/pages/security-page';

export const metadata: Metadata = { title: 'Security' };

const Page = () => {
  return <SecurityPage />;
};

export default Page;
