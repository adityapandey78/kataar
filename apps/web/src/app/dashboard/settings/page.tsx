import type { Metadata } from 'next';
import { ProfilePage } from '@/modules/settings/pages/profile-page';

export const metadata: Metadata = { title: 'Profile' };

const Page = () => {
  return <ProfilePage />;
};

export default Page;
