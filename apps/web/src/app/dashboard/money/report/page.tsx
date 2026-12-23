import type { Metadata } from 'next';
import { ReportPage } from '@/modules/money/pages/report-page';

export const metadata: Metadata = { title: 'Sales report' };

export default function Page() {
  return <ReportPage />;
}
