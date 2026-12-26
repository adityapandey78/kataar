'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PERMISSION } from '@kataar/shared';
import { BlankText } from '@/common/components/blank-text';
import { ButtonLink } from '@/common/components/button';
import { Calendar, People, Plus, Poster, Receipt, Rupee } from '@/common/components/icons';
import { Mark } from '@/common/components/logo';
import { Tabs } from '@/common/components/tabs';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';
import { AccountMenu } from '@/modules/dashboard/components/account-menu';

const BAR =
  'relative z-10 mx-auto flex w-full max-w-[84rem] flex-wrap items-center gap-x-4 px-5 lg:gap-x-10 lg:px-10';
const NAME =
  'display flex h-18 min-w-0 flex-1 items-center text-lg sm:text-xl lg:max-w-72 lg:flex-none lg:text-2xl';
const PLACES = 'places max-lg:order-last max-lg:w-full lg:grow lg:text-[1.0625rem]';

export const TopBar = () => {
  const { active, can } = useAccount();
  const pathname = usePathname();
  return (
    <header className={BAR}>
      <a
        href="#main"
        className="fixed top-2 left-2 z-50 -translate-y-20 rounded bg-ink px-4 py-3 font-bold text-canvas focus:translate-y-0"
      >
        Skip to content
      </a>
      <Link href={ROUTE.DASHBOARD} className={`${NAME} gap-3`}>
        <Mark className="h-6 shrink-0 max-lg:hidden" />
        <span data-cut="" className="truncate py-1">
          {active.name}
        </span>
      </Link>
      <div className={PLACES}>
        <PlaceTabs />
      </div>
      {can(PERMISSION.CATALOG_WRITE) && pathname !== ROUTE.NEW_EVENT && <CreateEventLink />}
      <AccountMenu />
    </header>
  );
};

const PlaceTabs = () => {
  const { can } = useAccount();
  const pathname = usePathname();
  const places = [
    { href: ROUTE.DASHBOARD, name: 'Today', icon: Calendar, isShown: true },
    { href: ROUTE.EVENTS, name: 'Events', icon: Poster, isShown: true },
    { href: ROUTE.ORDERS, name: 'Orders', icon: Receipt, isShown: can(PERMISSION.ORDER_READ) },
    { href: ROUTE.MONEY, name: 'Money', icon: Rupee, isShown: can(PERMISSION.ORDER_READ) },
    { href: ROUTE.TEAM, name: 'Team', icon: People, isShown: can(PERMISSION.TEAM_MANAGE) },
  ];
  const isOpen = (href: string) =>
    href === ROUTE.DASHBOARD ? pathname === href : pathname.startsWith(href);
  return (
    <Tabs
      label="Dashboard"
      tabs={places
        .filter(({ isShown }) => isShown)
        .map(({ href, name, icon }) => ({ href, name, icon, current: isOpen(href) }))}
    />
  );
};

const CreateEventLink = () => (
  <ButtonLink
    href={ROUTE.NEW_EVENT}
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
);

/** As tall as the bar. */
export const BlankTopBar = () => (
  <header className={BAR}>
    <span className={`blank ${NAME}`}>
      <BlankText width="8em" />
    </span>
    <div className={PLACES}>
      <div className="tabs blank">
        {['4ch', '5ch', '5ch', '5ch', '4ch'].map((width, place) => (
          <span key={place} className="flex items-center lg:min-h-11">
            <BlankText width={width} />
          </span>
        ))}
      </div>
    </div>
    <span className="btn blank w-11 !px-0" data-size="small" data-tone="quiet" />
  </header>
);
