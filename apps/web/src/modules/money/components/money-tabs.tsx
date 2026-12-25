'use client';
import { usePathname } from 'next/navigation';
import { PERMISSION } from '@kataar/shared';
import { Tabs } from '@/common/components/tabs';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';

export const MoneyTabs = () => {
  const { can } = useAccount();
  const pathname = usePathname();
  const tabs = [
    { href: ROUTE.MONEY, name: 'Earned' },
    ...(can(PERMISSION.PAYOUT_READ) ? [{ href: ROUTE.PAYOUTS, name: 'Payouts' }] : []),
    { href: ROUTE.MONEY_REPORT, name: 'Sales report' },
  ];
  return (
    <div className="mb-10 lg:mb-14">
      <Tabs label="Money" tabs={tabs.map((tab) => ({ ...tab, current: pathname === tab.href }))} />
    </div>
  );
};
