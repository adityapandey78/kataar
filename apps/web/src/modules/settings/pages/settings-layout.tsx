'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { type Permission, PERMISSION } from '@kataar/shared';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { Tabs } from '@/common/components/tabs';
import { useAccount } from '@/common/hooks/use-account';

const PAGES: { href: string; name: string; needs?: Permission }[] = [
  { href: '/dashboard/settings', name: 'Profile' },
  { href: '/dashboard/settings/security', name: 'Security' },
  { href: '/dashboard/settings/preferences', name: 'Preferences' },
  { href: '/dashboard/settings/organization', name: 'Organization' },
  { href: '/dashboard/settings/developers', name: 'Developers', needs: PERMISSION.API_KEY_MANAGE },
  { href: '/dashboard/settings/activity', name: 'Activity', needs: PERMISSION.AUDIT_READ },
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
