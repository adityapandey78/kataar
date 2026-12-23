'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { Tabs } from '@/common/components/tabs';

const PAGES = [
  { href: '/dashboard/settings', name: 'Profile' },
  { href: '/dashboard/settings/security', name: 'Security' },
  { href: '/dashboard/settings/preferences', name: 'Preferences' },
  { href: '/dashboard/settings/organization', name: 'Organization' },
];

export function SettingsLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <Page>
      <PageTitle>Settings</PageTitle>
      <Tabs label="Settings" tabs={PAGES.map((page) => ({ ...page, current: pathname === page.href }))} />
      <div className="mt-10 grid max-w-[48rem] gap-14 lg:mt-14">{children}</div>
    </Page>
  );
}
