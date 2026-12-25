import type { Metadata } from 'next';
import { WelcomePage } from '@/modules/auth/pages/welcome-page';

export const metadata: Metadata = { title: 'Name your store' };

const Page = () => {
  return <WelcomePage />;
};

export default Page;
