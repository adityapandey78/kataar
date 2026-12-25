'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { type Permission, PERMISSION } from '@kataar/shared';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { Tabs } from '@/common/components/tabs';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';

const PAGES: { href: string; name: string; needs?: Permission }[] = [
  { href: ROUTE.SETTINGS, name: 'Profile' },
  { href: ROUTE.SECURITY, name: 'Security' },
  { href: ROUTE.PREFERENCES, name: 'Preferences' },
  { href: ROUTE.ORGANIZATION, name: 'Organization' },
  { href: ROUTE.DEVELOPERS, name: 'Developers', needs: PERMISSION.API_KEY_MANAGE },
  { href: ROUTE.ACTIVITY, name: 'Activity', needs: PERMISSION.AUDIT_READ },
];

export const SettingsLayout = ({ children }: { children: ReactNode }) => {
  const { can } = useAccount();
  const pathname = usePathname();
  return (
    <Page>
      <PageTitle>Settings</PageTitle>
      <Tabs
        label="Settings"
        tabs={PAGES.filter(({ needs }) => !needs || can(needs)).map(({ href, name }) => ({
          href,
          name,
          current: pathname === href || pathname.startsWith(`${href}/webhooks/`),
        }))}
      />
      <div className="mt-10 grid max-w-[48rem] gap-14 lg:mt-14">{children}</div>
    </Page>
  );
};
