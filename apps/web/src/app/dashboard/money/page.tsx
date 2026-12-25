import type { Metadata } from 'next';
import { MoneyPage } from '@/modules/money/pages/money-page';

export const metadata: Metadata = { title: 'Money' };

const Page = () => {
  return <MoneyPage />;
};

export default Page;
