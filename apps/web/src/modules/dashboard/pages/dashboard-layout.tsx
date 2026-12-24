'use client';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import { DEFAULT_PREFERENCES } from '@kataar/shared';
import { Notice } from '@/common/components/notice';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { Panel, Row, Rows } from '@/common/components/panel';
import { TextButton } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { ROLES } from '@/common/constants/roles';
import { LOGGED_OUT } from '@/common/helpers/account-says';
import { loginPath } from '@/common/helpers/sign-in-path';
import { AccountContext } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useLoaded } from '@/common/hooks/use-loaded';
import { type Account, fetchAccount, signOut, switchOrganization } from '@/common/services/account';
import { BlankTopBar, TopBar } from '@/modules/dashboard/components/top-bar';
import { switched } from '@/modules/dashboard/helpers/says';
import '@/modules/dashboard/workspace.css';

/** Lets in whoever is signed in and acts for an organization, and sends everyone else to where that is put right. */
export function DashboardLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data: account, error, reload } = useLoaded(fetchAccount);

  const detour = detourFor(account, pathname);
  useEffect(() => {
    if (detour) window.location.replace(detour);
  }, [detour]);

  if (!account || detour) {
    return (
      <Workspace theme={DEFAULT_PREFERENCES.theme}>
        <BlankTopBar />
        <main id="main" tabIndex={-1} className="outline-none">
          <Page>
            <PlaceTitle pathname={pathname} />
            <Waiting what="your dashboard" error={error} onRetry={reload} lead />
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
        <ChooseOrganization organizations={account.organizations} onChosen={reload} />
      </Workspace>
    );
  }
  return (
    <AccountContext value={{ account, active, reload }}>
      <Workspace theme={preferences.theme}>
        <TopBar />
        <main id="main" tabIndex={-1} className="grow outline-none">
          {children}
        </main>
      </Workspace>
    </AccountContext>
  );
}

/** Places whose title stands at the top of the page and is known from the address. */
const TITLES = { '/dashboard/shows': 'Events', '/dashboard/orders': 'Orders', '/dashboard/money': 'Money', '/dashboard/money/payouts': 'Money', '/dashboard/money/report': 'Money', '/dashboard/team': 'Team' };

function PlaceTitle({ pathname }: { pathname: string }) {
  const title = pathname.startsWith('/dashboard/settings') ? 'Settings' : TITLES[pathname as keyof typeof TITLES];
  return title && <PageTitle>{title}</PageTitle>;
}

function LogOut() {
  const { busy, error, run } = useAction();
  return (
    <div className="mt-4">
      <TextButton busy={busy} onClick={() => void run(signOut, LOGGED_OUT, { leave: () => window.location.assign('/') })}>
        Log out
      </TextButton>
      {error && <Notice tone="failed">{error}</Notice>}
    </div>
  );
}

/** For someone who was removed from the organization they were working in. */
function ChooseOrganization({ organizations, onChosen }: { organizations: Account['organizations']; onChosen(): Promise<void> }) {
  const { busy, pressed, error, run } = useAction();
  return (
    <main className="mx-auto w-full max-w-xl px-5 pt-[12vh]">
      <PageTitle>Choose an organization</PageTitle>
      <p className="mb-10 text-lg text-mute">You are no longer on the team you had open.</p>
      <Panel title="Your organizations">
        {error && <Notice tone="failed">{error}</Notice>}
        <Rows>
          {organizations.map(({ id, name, role }) => (
            <Row
              key={id}
              title={name}
              detail={ROLES[role].name}
              action={
                <TextButton busy={busy && pressed === id} disabled={busy} aria-label={`Open ${name}`} onClick={() => void run(() => switchOrganization(id).then(onChosen), switched(name), { button: id })}>
                  Open
                </TextButton>
              }
            />
          ))}
        </Rows>
      </Panel>
    </main>
  );
}

function detourFor(account: Account | null | undefined, pathname: string): string | null {
  if (account === null) return loginPath(pathname);
  return account?.organizations.length === 0 ? '/welcome' : null;
}

const Workspace = ({ theme, children }: { theme: Account['preferences']['theme']; children: ReactNode }) => (
  <div className="workspace min-h-dvh" data-theme={theme}>
    {children}
  </div>
);
