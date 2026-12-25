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
import { NOTICE_TONE } from '@/common/constants/looks';
import { ROLES } from '@/common/constants/roles';
import { ROUTE } from '@/common/constants/routes';
import { LOGGED_OUT } from '@/common/helpers/account-says';
import { loginPath } from '@/common/helpers/sign-in-path';
import { AccountContext } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useAnswer, useForget } from '@/common/hooks/use-answer';
import { accountQuestion, signOut, switchOrganization } from '@/common/services/account';
import type { Account } from '@/common/types/services';
import { BlankTopBar, TopBar } from '@/modules/dashboard/components/top-bar';
import { switched } from '@/modules/dashboard/helpers/says';
import '@/modules/dashboard/workspace.css';

/** Somebody else may sign in in another tab, or choose another organization there. Asked at once when they come back to this one. */
const WHO_MS = 5 * 60_000;

/** Lets in whoever is signed in and acts for an organization, and sends everyone else to where that is put right. */
export const DashboardLayout = ({ children }: { children: ReactNode }) => {
  const pathname = usePathname();
  // Never out of memory: every key in here begins with who this says it is
  const {
    data: account,
    error,
    reload,
  } = useAnswer(accountQuestion, { fresh: true, every: WHO_MS });
  const who = account?.active ? `${account.user.id} ${account.active.id}` : null;
  const forget = useForget();
  useEffect(forget, [forget, who]);

  const detour = detourFor(account, pathname);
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
        <ChooseOrganization organizations={account.organizations} />
      </Workspace>
    );
  }
  return (
    // Begun anew for another person or organization, or a page would keep the rows of the one before until its own come
    <AccountContext key={who} value={{ account, active, reload }}>
      <Workspace theme={preferences.theme}>
        <TopBar />
        <main id="main" tabIndex={-1} className="grow outline-none">
          {children}
        </main>
      </Workspace>
    </AccountContext>
  );
};

/** Places whose title stands at the top of the page and is known from the address. */
const TITLES = {
  [ROUTE.EVENTS]: 'Events',
  [ROUTE.ORDERS]: 'Orders',
  [ROUTE.MONEY]: 'Money',
  [ROUTE.PAYOUTS]: 'Money',
  [ROUTE.MONEY_REPORT]: 'Money',
  [ROUTE.TEAM]: 'Team',
};

const PlaceTitle = ({ pathname }: { pathname: string }) => {
  const title = pathname.startsWith(ROUTE.SETTINGS)
    ? 'Settings'
    : TITLES[pathname as keyof typeof TITLES];
  return title && <PageTitle>{title}</PageTitle>;
};

const LogOut = () => {
  const { busy, error, run } = useAction();
  return (
    <div className="mt-4">
      <TextButton
        busy={busy}
        onClick={() => void run(signOut, LOGGED_OUT, { leave: () => window.location.assign('/') })}
      >
        Log out
      </TextButton>
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
    </div>
  );
};

/** For someone who was removed from the organization they were working in. */
const ChooseOrganization = ({ organizations }: { organizations: Account['organizations'] }) => {
  const { busy, pressed, error, run } = useAction();
  return (
    <main className="mx-auto w-full max-w-xl px-5 pt-[12vh]">
      <PageTitle>Choose an organization</PageTitle>
      <p className="mb-10 text-lg text-mute">You are no longer on the team you had open.</p>
      <Panel title="Your organizations">
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
        <Rows>
          {organizations.map(({ id, name, role }) => (
            <Row
              key={id}
              title={name}
              detail={ROLES[role].name}
              action={
                <TextButton
                  busy={busy && pressed === id}
                  disabled={busy}
                  aria-label={`Open ${name}`}
                  onClick={() =>
                    void run(() => switchOrganization(id), switched(name), {
                      button: id,
                      leave: () => window.location.assign(ROUTE.DASHBOARD),
                    })
                  }
                >
                  Open
                </TextButton>
              }
            />
          ))}
        </Rows>
      </Panel>
    </main>
  );
};

const detourFor = (account: Account | null | undefined, pathname: string): string | null => {
  if (account === null) {
    return loginPath(pathname);
  }
  return account?.organizations.length === 0 ? ROUTE.WELCOME : null;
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
