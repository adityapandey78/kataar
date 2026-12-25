import type { Metadata } from 'next';
import { HowPage } from '@/modules/explore/pages/how-page';

export const metadata: Metadata = {
  title: 'How we order events',
  description: 'Soonest first. Nobody can pay to stand higher, and everyone sees the same order.',
  alternates: { canonical: '/explore/how' },
};

const Page = () => {
  return <HowPage />;
};

export default Page;
