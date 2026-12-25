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
import { SIGNED_OUT } from '@/common/helpers/account-says';
import { signInPath } from '@/common/helpers/sign-in-path';
import { forgetPerson } from '@/common/helpers/this-device';
import { useAction } from '@/common/hooks/use-action';
import { useAnswer } from '@/common/hooks/use-answer';
import { accountQuestion } from '@/common/services/account';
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

interface Props {
  store?: { name: string; slug: string };
  /** Whoever has the address of this page can use it, so no other address may carry it. */
  isSecret?: boolean;
  children: ReactNode;
}

/** The frame around every page a buyer sees. In a store it carries the store's name, and is otherwise the same. */
export const Shell = ({ store, isSecret = false, children }: Props) => {
  const { viewer, signedOut, failed, refresh } = useViewer();
  useEffect(() => {
    if (!failed) {
      return;
    }
    const timer = setTimeout(() => void refresh(), ASK_AGAIN_MS * (1 + Math.random()));
    return () => clearTimeout(timer);
  }, [failed, refresh]);
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const name = store?.name ?? 'Kataar';
  const address = query ? `${pathname}?${query}` : pathname;
  const here = isSecret ? EXPLORE : address;
  const signingIn = pathname.endsWith('/sign-in');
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
            href={store ? `/${store.slug}` : EXPLORE}
            className="display flex min-h-11 min-w-0 items-center text-xl drop-shadow-[0_1px_8px_rgb(0_0_0/.8)] lg:text-2xl"
          >
            <span className="truncate py-1">{name}</span>
          </Link>
          <nav aria-label="Main" className="flex shrink-0 items-center gap-4 lg:gap-8">
            <Place
              href={EXPLORE}
              icon={Search}
              current={pathname === EXPLORE || pathname.startsWith(`${EXPLORE}/`)}
            >
              Explore
            </Place>
            <Place
              href={signedOut ? signInPath(null, TICKETS) : TICKETS}
              icon={Ticket}
              current={pathname === TICKETS}
            >
              <span className="max-sm:sr-only">My </span>
              <span className="max-sm:capitalize">tickets</span>
            </Place>
            {viewer && <AccountMenu email={viewer.email} />}
            {!viewer && !signingIn && (
              // Its place is kept while nobody knows, and nobody who is signed in sees it for a moment
              <ButtonLink
                href={signInPath(store?.slug ?? null, here)}
                size={BUTTON_SIZE.SMALL}
                className={signedOut ? '' : 'invisible'}
              >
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
        {signedOut || failed ? <SoundSwitch /> : <span>{name}</span>}
        {store && (
          <Link href={EXPLORE} className="flex min-h-11 shrink-0 items-center hover:text-ink">
            Ticketing by Kataar
          </Link>
        )}
      </footer>
    </div>
  );
};

const Place = ({
  href,
  icon: Icon,
  current,
  children,
}: {
  href: string;
  icon: IconType;
  current: boolean;
  children: ReactNode;
}) => {
  return (
    <Link href={href} aria-current={current ? 'page' : undefined} className="shell-place">
      <span className="flex items-center gap-2">
        {/* On a phone the name of the store needs the room */}
        <Icon className="size-5 max-sm:hidden" />
        <span>{children}</span>
      </span>
    </Link>
  );
};

const AccountMenu = ({ email }: { email: string }) => {
  const { busy, error, run } = useAction();
  // Only for the way to the other side. Without it the menu is whole, so nothing is said when it fails.
  const { data: account, reload } = useAnswer(accountQuestion);
  // Somebody else signed in in another tab
  const isOther = Boolean(account && account.user.email !== email);
  useEffect(() => {
    if (isOther) {
      void reload();
    }
  }, [isOther, reload]);
  const sells = !isOther && (account?.organizations.length ?? 0) > 0;
  const signOut = () => void run(() => orThrow(authClient.signOut()), SIGNED_OUT, { leave });
  return (
    <DropMenu
      title="Account"
      face={email[0]}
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
            {sells && (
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
