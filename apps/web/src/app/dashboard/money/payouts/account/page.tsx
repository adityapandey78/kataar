import type { Metadata } from 'next';
import { PayoutAccountPage } from '@/modules/money/pages/payout-account-page';

export const metadata: Metadata = { title: 'Bank account' };

const Page = () => {
  return <PayoutAccountPage />;
};

export default Page;
