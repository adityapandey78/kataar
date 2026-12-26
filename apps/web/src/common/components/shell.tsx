'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import { Button, ButtonLink } from '@/common/components/button';
import { DropMenu } from '@/common/components/controls';
import { type Icon as IconType, Leave, Search, Swap, Ticket } from '@/common/components/icons';
import { SoundSwitch } from '@/common/components/sound-switch';
import { ActionLink } from '@/common/components/text-button';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { SIGNED_OUT } from '@/common/helpers/account-messages';
import { clearPersonalStorage } from '@/common/helpers/personal-storage';
import { signInPath } from '@/common/helpers/sign-in-path';
import { useAction } from '@/common/hooks/use-action';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { accountQuery } from '@/common/services/account';
import { authClient, throwOnAuthError, useViewer } from '@/common/services/auth-client';
import type { ShellProps } from '@/common/types/components';
import type { Viewer } from '@/common/types/viewer';

/** Up to twice as long by chance, so that everyone does not come back at once after an outage. */
const RETRY_MS = 5_000;

export const Shell = ({ store, isSecret = false, children }: ShellProps) => {
  const { viewer, signedOut, failed, refresh } = useViewer();
  useEffect(() => {
    if (!failed) {
      return;
    }
    const timer = setTimeout(() => void refresh(), RETRY_MS * (1 + Math.random()));
    return () => clearTimeout(timer);
  }, [failed, refresh]);
  const name = store?.name ?? 'Kataar';
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="fixed top-2 left-2 z-50 -translate-y-20 rounded bg-ink px-4 py-3 font-bold text-canvas focus:translate-y-0"
      >
        Skip to content
      </a>
      <header className="absolute inset-x-0 top-0 z-30">
        <div className="mx-auto flex h-18 max-w-[84rem] items-center justify-between gap-4 px-5 lg:px-10">
          <Link
            href={store ? `/${store.slug}` : ROUTE.EXPLORE}
            className="display flex min-h-11 min-w-0 items-center text-xl drop-shadow-[0_1px_8px_rgb(0_0_0/.8)] lg:text-2xl"
          >
            <span className="truncate py-1">{name}</span>
          </Link>
          <MainNav
            storeSlug={store?.slug ?? null}
            isSecret={isSecret}
            viewer={viewer}
            isSignedOut={signedOut}
          />
        </div>
      </header>
      <main id="main" tabIndex={-1} className="grow outline-none">
        {children}
      </main>
      <footer className="mx-auto flex w-full max-w-[84rem] items-center justify-between gap-6 px-5 pt-16 pb-8 text-[0.9375rem] text-faint lg:px-10">
        {/* Whoever is signed in has the switch in their menu */}
        {signedOut || failed ? <SoundSwitch /> : <span>{name}</span>}
        {store && (
          <Link href={ROUTE.EXPLORE} className="flex min-h-11 shrink-0 items-center hover:text-ink">
            Ticketing by Kataar
          </Link>
        )}
      </footer>
    </div>
  );
};

const MainNav = ({
  storeSlug,
  isSecret,
  viewer,
  isSignedOut,
}: {
  storeSlug: string | null;
  isSecret: boolean;
  viewer: Viewer;
  isSignedOut: boolean;
}) => {
  const pathname = usePathname();
  const isExplore = pathname === ROUTE.EXPLORE || pathname.startsWith(`${ROUTE.EXPLORE}/`);
  const isSignInPage = pathname.endsWith(ROUTE.SIGN_IN);
  return (
    <nav aria-label="Main" className="flex shrink-0 items-center gap-4 lg:gap-8">
      <NavLink href={ROUTE.EXPLORE} icon={Search} isCurrent={isExplore}>
        Explore
      </NavLink>
      <NavLink
        href={isSignedOut ? signInPath(null, ROUTE.MY_TICKETS) : ROUTE.MY_TICKETS}
        icon={Ticket}
        isCurrent={pathname === ROUTE.MY_TICKETS}
      >
        <span className="max-sm:sr-only">My </span>
        <span className="max-sm:capitalize">tickets</span>
      </NavLink>
      {viewer && <AccountMenu email={viewer.email} />}
      {!viewer && !isSignInPage && (
        <SignInButton storeSlug={storeSlug} isSecret={isSecret} isSignedOut={isSignedOut} />
      )}
    </nav>
  );
};

const NavLink = ({
  href,
  icon: Icon,
  isCurrent,
  children,
}: {
  href: string;
  icon: IconType;
  isCurrent: boolean;
  children: ReactNode;
}) => (
  <Link href={href} aria-current={isCurrent ? 'page' : undefined} className="shell-place">
    <span className="flex items-center gap-2">
      {/* On a phone the name of the store needs the room */}
      <Icon className="size-5 max-sm:hidden" />
      <span>{children}</span>
    </span>
  </Link>
);

/** Its place is kept while nobody knows who is here, and nobody who is signed in sees it for a moment. */
const SignInButton = ({
  storeSlug,
  isSecret,
  isSignedOut,
}: {
  storeSlug: string | null;
  isSecret: boolean;
  isSignedOut: boolean;
}) => {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const currentAddress = query ? `${pathname}?${query}` : pathname;
  return (
    <ButtonLink
      href={signInPath(storeSlug, isSecret ? ROUTE.EXPLORE : currentAddress)}
      size={BUTTON_SIZE.SMALL}
      className={isSignedOut ? '' : 'invisible'}
    >
      Sign in
    </ButtonLink>
  );
};

/** Loads the page afresh, so that nothing on the next one remembers who was signed in. */
const leaveForHome = () => {
  clearPersonalStorage();
  window.location.assign('/');
};

const AccountMenu = ({ email }: { email: string }) => {
  const { busy, error, run } = useAction();
  // Only for the link to the organizer's side. Without it the menu is whole, so nothing is said when it fails
  const { data: account, reload } = useApiQuery(accountQuery);
  // Somebody else signed in in another tab
  const isOtherAccount = Boolean(account && account.user.email !== email);
  useEffect(() => {
    if (isOtherAccount) {
      void reload();
    }
  }, [isOtherAccount, reload]);
  const isOrganizer = !isOtherAccount && (account?.organizations.length ?? 0) > 0;
  const signOut = () =>
    void run(() => throwOnAuthError(authClient.signOut()), SIGNED_OUT, { navigate: leaveForHome });
  return (
    <DropMenu
      title="Account"
      buttonContent={email[0]}
      aria-label={`Account, ${email}`}
      data-name={email}
      className="btn w-11 !px-0 uppercase"
      data-size="small"
    >
      {() => (
        <>
          <p className="label text-mute">Signed in as</p>
          <p className="mt-1 mb-4 font-semibold break-words">{email}</p>
          <div className="mb-5 border-t border-line pt-2">
            {isOrganizer && (
              <ActionLink href="/" className="gap-3">
                <Swap />
                Switch to selling
              </ActionLink>
            )}
            <SoundSwitch />
          </div>
          {error && (
            <p role="alert" className="mb-3 font-medium text-alert">
              {error}
            </p>
          )}
          <Button size={BUTTON_SIZE.SMALL} className="w-full" busy={busy} onClick={signOut}>
            <Leave />
            Sign out
          </Button>
        </>
      )}
    </DropMenu>
  );
};
