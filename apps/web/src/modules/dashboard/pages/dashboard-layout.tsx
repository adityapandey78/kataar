'use client';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import { DEFAULT_PREFERENCES, MINUTE_MS } from '@kataar/shared';
import { Notice } from '@/common/components/notice';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { TextButton } from '@/common/components/text-button';
import { LoadingOrError } from '@/common/components/waiting';
import { NOTICE_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { AccountContext } from '@/common/hooks/use-account';
import { useApiQuery, useClearPrivateQueries } from '@/common/hooks/use-api-query';
import { accountQuery } from '@/common/services/account';
import type { Account } from '@/common/types/services';
import { ChooseOrganization } from '@/modules/dashboard/components/choose-organization';
import { BlankTopBar, TopBar } from '@/modules/dashboard/components/top-bar';
import { getDetour } from '@/modules/dashboard/helpers/detour';
import { useSwitchAccount } from '@/modules/dashboard/hooks/use-switch-account';
import '@/modules/dashboard/workspace.css';

/** Somebody else may sign in in another tab, or choose another organization there. Asked at once when they come back to this one. */
const ACCOUNT_CHECK_MS = 5 * MINUTE_MS;

export const DashboardLayout = ({ children }: { children: ReactNode }) => {
  const pathname = usePathname();
  // Never out of memory: every key in here begins with who this says it is
  const {
    data: account,
    error,
    reload,
  } = useApiQuery(accountQuery, { skipCache: true, refetchInterval: ACCOUNT_CHECK_MS });
  const personAndOrganization = account?.active ? `${account.user.id} ${account.active.id}` : null;
  const clearPrivateQueries = useClearPrivateQueries();
  useEffect(clearPrivateQueries, [clearPrivateQueries, personAndOrganization]);

  const detour = getDetour(account, pathname);
  useEffect(() => {
    if (detour) {
      window.location.replace(detour);
    }
  }, [detour]);

  if (!account || detour) {
    return (
      <Workspace theme={DEFAULT_PREFERENCES.theme}>
        <BlankTopBar />
        <main id="main" tabIndex={-1} className="outline-none">
          <Page>
            <PlaceTitle pathname={pathname} />
            <LoadingOrError what="your dashboard" error={error} onRetry={reload} isMain />
            {error && <LogOut />}
          </Page>
        </main>
      </Workspace>
    );
  }
  const { active, preferences } = account;
  if (!active) {
    return (
      <Workspace theme={preferences.theme}>
        <ChooseOrganization organizations={account.organizations} />
      </Workspace>
    );
  }
  return (
    // Begun anew for another person or organization, or a page would keep the rows of the one before until its own come
    <AccountContext key={personAndOrganization} value={{ account, active, reload }}>
      <Workspace theme={preferences.theme}>
        <TopBar />
        <main id="main" tabIndex={-1} className="grow outline-none">
          {children}
        </main>
      </Workspace>
    </AccountContext>
  );
};

const TITLES: Readonly<Record<string, string>> = {
  [ROUTE.EVENTS]: 'Events',
  [ROUTE.ORDERS]: 'Orders',
  [ROUTE.MONEY]: 'Money',
  [ROUTE.PAYOUTS]: 'Money',
  [ROUTE.MONEY_REPORT]: 'Money',
  [ROUTE.TEAM]: 'Team',
};

const PlaceTitle = ({ pathname }: { pathname: string }) => {
  const title = pathname.startsWith(ROUTE.SETTINGS) ? 'Settings' : TITLES[pathname];
  return title && <PageTitle>{title}</PageTitle>;
};

const LogOut = () => {
  const { busy, error, logOut } = useSwitchAccount();
  return (
    <div className="mt-4">
      <TextButton busy={busy} onClick={logOut}>
        Log out
      </TextButton>
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
    </div>
  );
};

const Workspace = ({
  theme,
  children,
}: {
  theme: Account['preferences']['theme'];
  children: ReactNode;
}) => (
  <div className="workspace min-h-dvh" data-theme={theme}>
    {children}
  </div>
);
