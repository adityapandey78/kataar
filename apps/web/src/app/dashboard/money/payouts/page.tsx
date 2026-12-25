import type { Metadata } from 'next';
import { PayoutsPage } from '@/modules/money/pages/payouts-page';

export const metadata: Metadata = { title: 'Payouts' };

const Page = () => {
  return <PayoutsPage />;
};

export default Page;
