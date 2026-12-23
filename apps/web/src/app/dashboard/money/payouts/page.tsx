import type { Metadata } from 'next';
import { PayoutsPage } from '@/modules/money/pages/payouts-page';

export const metadata: Metadata = { title: 'Payouts' };

export default function Page() {
  return <PayoutsPage />;
}
