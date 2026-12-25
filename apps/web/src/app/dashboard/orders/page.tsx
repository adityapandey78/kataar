import type { Metadata } from 'next';
import { OrdersPage } from '@/modules/orders/pages/orders-page';

export const metadata: Metadata = { title: 'Orders' };

const Page = () => {
  return <OrdersPage />;
};

export default Page;
