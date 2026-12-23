import type { Metadata } from 'next';
import { TodayPage } from '@/modules/dashboard/pages/today-page';

export const metadata: Metadata = { title: 'Today' };

export default function Page() {
  return <TodayPage />;
}
