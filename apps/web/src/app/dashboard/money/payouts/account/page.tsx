import type { Metadata } from 'next';
import { PayoutAccountPage } from '@/modules/money/pages/payout-account-page';

export const metadata: Metadata = { title: 'Bank account' };

export default function Page() {
  return <PayoutAccountPage />;
}
