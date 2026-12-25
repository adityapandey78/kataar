import type { Metadata } from 'next';
import { TodayPage } from '@/modules/dashboard/pages/today-page';

export const metadata: Metadata = { title: 'Today' };

const Page = () => {
  return <TodayPage />;
};

export default Page;
