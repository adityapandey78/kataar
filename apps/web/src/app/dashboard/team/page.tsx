import type { Metadata } from 'next';
import { TeamPage } from '@/modules/team/pages/team-page';

export const metadata: Metadata = { title: 'Team' };

const Page = () => {
  return <TeamPage />;
};

export default Page;
