import type { Metadata } from 'next';
import { ActivityPage } from '@/modules/settings/pages/activity-page';

export const metadata: Metadata = { title: 'Activity' };

const Page = () => {
  return <ActivityPage />;
};

export default Page;
