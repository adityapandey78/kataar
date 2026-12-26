import { BackLink } from '@/common/components/text-button';
import { ROUTE } from '@/common/constants/routes';

export const AllOrdersLink = () => (
  <BackLink href={ROUTE.ORDERS} className="-mt-4 mb-4">
    All orders
  </BackLink>
);
