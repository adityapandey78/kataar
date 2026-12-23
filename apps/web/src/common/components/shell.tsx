'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import { Button, ButtonLink } from '@/common/components/button';
import { ActionLink } from '@/common/components/text-button';
import { signInPath } from '@/common/helpers/sign-in-path';
import { forgetPerson } from '@/common/helpers/this-device';
import { useAction } from '@/common/hooks/use-action';
import { useLoaded } from '@/common/hooks/use-loaded';
import { fetchAccount } from '@/common/services/account';
import { authClient, orThrow, useViewer } from '@/common/services/auth-client';

const EXPLORE = '/explore';
const TICKETS = '/tickets';
/** Up to twice as long by chance, so that everyone does not come back at once after an outage. */
const ASK_AGAIN_MS = 5_000;
/** Afresh, so that nothing on the next page remembers who was signed in. */
const leave = () => {
  forgetPerson();
  window.location.assign('/');
};

/** The frame around every page a buyer sees. In a store it carries the store's name, and is otherwise the same. */
export function Shell({ store, children }: { store?: { name: string; slug: string }; children: ReactNode }) {
  const { viewer, signedOut, failed, refresh } = useViewer();
  useEffect(() => {
    if (!failed) return;
    const timer = setTimeout(() => void refresh(), ASK_AGAIN_MS * (1 + Math.random()));
    return () => clearTimeout(timer);
  }, [failed, refresh]);
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const name = store?.name ?? 'Kataar';
  const here = query ? `${pathname}?${query}` : pathname;
  const signingIn = pathname.endsWith('/sign-in');
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="fixed top-2 left-2 z-50 -translate-y-20 rounded bg-ink px-4 py-3 font-bold text-canvas focus:translate-y-0">
        Skip to content
      </a>
      <header className="absolute inset-x-0 top-0 z-30">
        <div className="mx-auto flex h-18 max-w-[84rem] items-center justify-between gap-4 px-5 lg:px-10">
          <Link href={store ? `/${store.slug}` : EXPLORE} className="display flex min-h-11 min-w-0 items-center text-xl drop-shadow-[0_1px_8px_rgb(0_0_0/.8)] lg:text-2xl">
            <span className="truncate py-1">{name}</span>
          </Link>
          <nav aria-label="Main" className="flex shrink-0 items-center gap-4 lg:gap-8">
            <Place href={EXPLORE} current={pathname === EXPLORE}>
              Explore
            </Place>
            <Place href={signedOut ? signInPath(null, TICKETS) : TICKETS} current={pathname === TICKETS}>
              <span className="max-sm:sr-only">My </span>
              <span className="max-sm:capitalize">tickets</span>
            </Place>
            {viewer && <AccountMenu email={viewer.email} />}
            {!viewer && !signingIn && (
              // Its place is kept while nobody knows, and nobody who is signed in sees it for a moment
              <ButtonLink href={signInPath(store?.slug ?? null, here)} size="small" className={signedOut ? '' : 'invisible'}>
                Sign in
              </ButtonLink>
            )}
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="grow outline-none">
        {children}
      </main>
      <footer className="mx-auto flex w-full max-w-[84rem] items-center justify-between gap-6 px-5 pt-16 pb-8 text-[0.9375rem] text-faint lg:px-10">
        <span>{name}</span>
        {store && (
          <Link href={EXPLORE} className="flex min-h-11 shrink-0 items-center hover:text-ink">
            Ticketing by Kataar
          </Link>
        )}
      </footer>
    </div>
  );
}

function Place({ href, current, children }: { href: string; current: boolean; children: ReactNode }) {
  return (
    <Link href={href} aria-current={current ? 'page' : undefined} className="shell-place">
      <span>{children}</span>
    </Link>
  );
}

function AccountMenu({ email }: { email: string }) {
  const { busy, error, run } = useAction();
  // Only for the way to the other side. Without it the menu is whole, so nothing is said when it fails.
  const { data: account } = useLoaded(fetchAccount);
  const sells = (account?.organizations.length ?? 0) > 0;
  const signOut = () => void run(() => orThrow(authClient.signOut())).then((out) => out && leave());
  return (
    <>
      <button type="button" popoverTarget="account" aria-label="Account" className="btn w-11 !px-0 uppercase" data-size="small">
        {email[0]}
      </button>
      <div id="account" popover="auto" className="inset-auto top-18 right-5 m-0 w-72 rounded-lg bg-lifted p-5 text-ink shadow-[0_0_0_1px_var(--color-line),0_30px_60px_rgb(0_0_0/.8)] lg:right-[max(2.5rem,calc(50vw-39.5rem))]">
        <p className="label text-mute">Signed in as</p>
        <p className="mt-1 mb-4 font-semibold break-words">{email}</p>
        {sells && (
          <p className="mb-4 border-t border-line pt-2">
            <ActionLink href="/">Switch to selling</ActionLink>
          </p>
        )}
        {error && (
          <p role="alert" className="mb-3 font-medium text-alert">
            {error}
          </p>
        )}
        <Button size="small" className="w-full" busy={busy} onClick={signOut}>
          Sign out
        </Button>
      </div>
    </>
  );
}
