'use client';
import { closeDrop } from '@/common/components/drop';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ButtonLink } from '@/common/components/button';
import { Strokes } from '@/common/components/strokes';
import { Tabs } from '@/common/components/tabs';
import { ActionLink, TextButton } from '@/common/components/text-button';
import { ROLES } from '@/common/constants/roles';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { signOut, switchOrganization } from '@/common/services/account';

const CREATE = '/dashboard/shows/new';
const MENU_ID = 'account-menu';

const BAR = 'relative z-10 mx-auto flex w-full max-w-[84rem] flex-wrap items-center gap-x-4 px-5 lg:gap-x-10 lg:px-10';
const NAME = 'display flex h-18 min-w-0 flex-1 items-center text-lg sm:text-xl lg:max-w-72 lg:flex-none lg:text-2xl';
const PLACES = 'max-lg:order-last max-lg:-mx-5 max-lg:w-[calc(100%+2.5rem)] lg:grow';
const PLACES_SCROLL = 'max-lg:overflow-x-auto max-lg:px-5 [&_a]:text-[1.0625rem]';

export function TopBar() {
  const { active, can } = useAccount();
  const pathname = usePathname();
  const pages = [
    { href: '/dashboard', name: 'Today', shown: true },
    { href: '/dashboard/shows', name: 'Events', shown: true },
    { href: '/dashboard/orders', name: 'Orders', shown: can('order.read') },
    { href: '/dashboard/money', name: 'Money', shown: can('order.read') },
    { href: '/dashboard/team', name: 'Team', shown: can('team.manage') },
  ].filter(({ shown }) => shown);
  const isOpen = (href: string) => (href === '/dashboard' ? pathname === href : pathname.startsWith(href));

  return (
    <header className={BAR}>
      <a href="#main" className="fixed top-2 left-2 z-50 -translate-y-20 rounded bg-ink px-4 py-3 font-bold text-canvas focus:translate-y-0">
        Skip to content
      </a>
      <Link href="/dashboard" className={NAME}>
        <span className="truncate py-1">{active.name}</span>
      </Link>
      <div className={PLACES}>
        <div className={PLACES_SCROLL}>
          <Tabs label="Dashboard" tabs={pages.map(({ href, name }) => ({ href, name, current: isOpen(href) }))} />
        </div>
      </div>
      {can('catalog.write') && pathname !== CREATE && (
        <ButtonLink href={CREATE} size="small" aria-label="Create event" className="!px-3.5 lg:-mr-5">
          <span aria-hidden>+ Create</span>
          <span aria-hidden className="-ml-1.5 max-lg:hidden">
            event
          </span>
        </ButtonLink>
      )}
      <AccountMenu />
    </header>
  );
}

/** As tall as the bar, before it is known whose it is and which places they may go to. */
export const BlankTopBar = () => (
  <header className={BAR}>
    <span className={`blank ${NAME}`}>
      <Strokes w="8em" />
    </span>
    <div className={PLACES}>
      <div className={`tabs blank ${PLACES_SCROLL}`}>
        {['4ch', '5ch', '5ch', '5ch', '4ch'].map((width, place) => (
          <span key={place} className="flex min-h-11 items-center text-[1.0625rem]">
            <Strokes w={width} />
          </span>
        ))}
      </div>
    </div>
    <span className="btn blank w-11 !px-0" data-size="small" data-tone="quiet" />
  </header>
);

function AccountMenu() {
  const { account, active } = useAccount();
  const { busy, error, run } = useAction();
  const others = account.organizations.filter(({ id }) => id !== active.id);
  // Full page loads: nothing of the previous person or organization may stay on screen.
  const leaveTo = (path: string, action: () => Promise<unknown>) => void run(action).then((done) => done && window.location.assign(path));

  return (
    <>
      <button type="button" popoverTarget={MENU_ID} aria-label="Your account" className="btn w-11 !px-0" data-size="small" data-tone="quiet">
        <span aria-hidden>{initials(account.user.name || account.user.email)}</span>
      </button>
      <div id={MENU_ID} popover="auto" className="workspace-menu">
        <p className="font-bold break-words">{account.user.name}</p>
        <p className="break-words text-mute">{account.user.email}</p>
        <p className="mt-1 text-mute">
          {ROLES[active.role].name} at {active.name}
        </p>
        {error && (
          <p role="alert" className="mt-2 font-medium text-alert">
            {error}
          </p>
        )}
        <ul className="mt-4 border-t border-line pt-2">
          {others.map(({ id, name }) => (
            <li key={id}>
              <TextButton disabled={busy} className="text-left" onClick={() => leaveTo('/dashboard', () => switchOrganization(id))}>
                Switch to {name}
              </TextButton>
            </li>
          ))}
          <li>
            <ActionLink href="/dashboard/settings" onClick={(event) => closeDrop(event.currentTarget)}>
              Settings
            </ActionLink>
          </li>
          <li>
            <ActionLink href="/welcome">Add an organization</ActionLink>
          </li>
          <li>
            <ActionLink href="/">Switch to buying</ActionLink>
          </li>
          <li>
            <TextButton disabled={busy} onClick={() => leaveTo('/', signOut)}>
              Log out
            </TextButton>
          </li>
        </ul>
      </div>
    </>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0]?.toUpperCase())
    .join('');
