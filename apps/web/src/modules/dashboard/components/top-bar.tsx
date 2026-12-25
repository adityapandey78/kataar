'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PERMISSION } from '@kataar/shared';
import { ButtonLink } from '@/common/components/button';
import { DropMenu } from '@/common/components/controls';
import {
  Calendar,
  Leave,
  People,
  Plus,
  Poster,
  Receipt,
  Rupee,
  Settings,
  Swap,
} from '@/common/components/icons';
import { SoundSwitch } from '@/common/components/sound-switch';
import { Strokes } from '@/common/components/strokes';
import { Tabs } from '@/common/components/tabs';
import { ActionLink, TextButton } from '@/common/components/text-button';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { ROLES } from '@/common/constants/roles';
import { ROUTE } from '@/common/constants/routes';
import { LOGGED_OUT } from '@/common/helpers/account-says';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { signOut, switchOrganization } from '@/common/services/account';
import type { Says } from '@/common/types/helpers';
import { switched } from '@/modules/dashboard/helpers/says';

const CREATE = ROUTE.NEW_EVENT;

const BAR =
  'relative z-10 mx-auto flex w-full max-w-[84rem] flex-wrap items-center gap-x-4 px-5 lg:gap-x-10 lg:px-10';
const NAME =
  'display flex h-18 min-w-0 flex-1 items-center text-lg sm:text-xl lg:max-w-72 lg:flex-none lg:text-2xl';
const PLACES = 'places max-lg:order-last max-lg:w-full lg:grow lg:text-[1.0625rem]';

export const TopBar = () => {
  const { active, can } = useAccount();
  const pathname = usePathname();
  const pages = [
    { href: ROUTE.DASHBOARD, name: 'Today', icon: Calendar, shown: true },
    { href: ROUTE.EVENTS, name: 'Events', icon: Poster, shown: true },
    { href: ROUTE.ORDERS, name: 'Orders', icon: Receipt, shown: can(PERMISSION.ORDER_READ) },
    { href: ROUTE.MONEY, name: 'Money', icon: Rupee, shown: can(PERMISSION.ORDER_READ) },
    { href: ROUTE.TEAM, name: 'Team', icon: People, shown: can(PERMISSION.TEAM_MANAGE) },
  ].filter(({ shown }) => shown);
  const isOpen = (href: string) =>
    href === ROUTE.DASHBOARD ? pathname === href : pathname.startsWith(href);

  return (
    <header className={BAR}>
      <a
        href="#main"
        className="fixed top-2 left-2 z-50 -translate-y-20 rounded bg-ink px-4 py-3 font-bold text-canvas focus:translate-y-0"
      >
        Skip to content
      </a>
      <Link href={ROUTE.DASHBOARD} className={NAME}>
        <span data-cut="" className="truncate py-1">
          {active.name}
        </span>
      </Link>
      <div className={PLACES}>
        <Tabs
          label="Dashboard"
          tabs={pages.map(({ href, name, icon }) => ({ href, name, icon, current: isOpen(href) }))}
        />
      </div>
      {can(PERMISSION.CATALOG_WRITE) && pathname !== CREATE && (
        <ButtonLink
          href={CREATE}
          size={BUTTON_SIZE.SMALL}
          aria-label="Create event"
          className="!px-3.5 lg:-mr-5"
        >
          <Plus className="size-4" />
          <span aria-hidden>Create</span>
          <span aria-hidden className="-ml-1.5 max-lg:hidden">
            event
          </span>
        </ButtonLink>
      )}
      <AccountMenu />
    </header>
  );
};

/** As tall as the bar, before it is known whose it is and which places they may go to. */
export const BlankTopBar = () => (
  <header className={BAR}>
    <span className={`blank ${NAME}`}>
      <Strokes w="8em" />
    </span>
    <div className={PLACES}>
      <div className="tabs blank">
        {['4ch', '5ch', '5ch', '5ch', '4ch'].map((width, place) => (
          <span key={place} className="flex items-center lg:min-h-11">
            <Strokes w={width} />
          </span>
        ))}
      </div>
    </div>
    <span className="btn blank w-11 !px-0" data-size="small" data-tone="quiet" />
  </header>
);

const AccountMenu = () => {
  const { account, active } = useAccount();
  const { busy, pressed, error, run } = useAction();
  const others = account.organizations.filter(({ id }) => id !== active.id);
  // Full page loads: nothing of the previous person or organization may stay on screen.
  const leaveTo = (path: string, action: () => Promise<unknown>, says: Says, button?: string) =>
    void run(action, says, { button, leave: () => window.location.assign(path) });

  return (
    <DropMenu
      title="Your account"
      face={initials(account.user.name || account.user.email)}
      aria-label={`Your account, ${account.user.email}`}
      data-name={account.user.email}
      className="btn w-11 !px-0"
      data-size="small"
      data-tone="quiet"
    >
      {(close) => (
        <>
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
                <TextButton
                  busy={busy && pressed === id}
                  disabled={busy}
                  className="gap-3 text-left"
                  onClick={() =>
                    leaveTo(
                      ROUTE.DASHBOARD,
                      () => switchOrganization(id),
                      switched(name, active.name),
                      id,
                    )
                  }
                >
                  <Swap />
                  Switch to {name}
                </TextButton>
              </li>
            ))}
            <li>
              <ActionLink href={ROUTE.SETTINGS} className="gap-3" onClick={close}>
                <Settings />
                Settings
              </ActionLink>
            </li>
            <li>
              <ActionLink href={ROUTE.WELCOME} className="gap-3">
                <Plus />
                Add an organization
              </ActionLink>
            </li>
            <li>
              <ActionLink href="/" className="gap-3">
                <Swap />
                Switch to buying
              </ActionLink>
            </li>
            <li>
              <SoundSwitch />
            </li>
            <li>
              <TextButton
                busy={busy && !pressed}
                disabled={busy}
                className="gap-3"
                onClick={() => leaveTo('/', signOut, LOGGED_OUT)}
              >
                <Leave />
                Log out
              </TextButton>
            </li>
          </ul>
        </>
      )}
    </DropMenu>
  );
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0]?.toUpperCase())
    .join('');
