'use client';
import { usePathname } from 'next/navigation';
import { Tabs } from '@/common/components/tabs';
import { useAccount } from '@/common/hooks/use-account';

export const MoneyTabs = () => {
  const { can } = useAccount();
  const pathname = usePathname();
  const tabs = [
    { href: '/dashboard/money', name: 'Earned' },
    ...(can('payout.read') ? [{ href: '/dashboard/money/payouts', name: 'Payouts' }] : []),
    { href: '/dashboard/money/report', name: 'Sales report' },
  ];
  return (
    <div className="mb-10 lg:mb-14">
      <Tabs label="Money" tabs={tabs.map((tab) => ({ ...tab, current: pathname === tab.href }))} />
    </div>
  );
};
