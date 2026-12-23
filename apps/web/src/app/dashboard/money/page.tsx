import type { Metadata } from 'next';
import { MoneyPage } from '@/modules/money/pages/money-page';

export const metadata: Metadata = { title: 'Money' };

export default function Page() {
  return <MoneyPage />;
}
