import type { Metadata } from 'next';
import { ReportPage } from '@/modules/money/pages/report-page';

export const metadata: Metadata = { title: 'Sales report' };

const Page = () => {
  return <ReportPage />;
};

export default Page;
