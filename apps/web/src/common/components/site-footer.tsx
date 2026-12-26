import Link from 'next/link';
import { Logo, Mark } from '@/common/components/logo';
import { SoundSwitch } from '@/common/components/sound-switch';
import { OPEN_STORE_LABEL } from '@/common/constants/demo';
import { ROUTE } from '@/common/constants/routes';
import { SOURCE_CODE_URL } from '@/common/constants/site';
import { openStorePath, signInPath } from '@/common/helpers/sign-in-path';
import type { SiteFooterProps, StoreFooterProps } from '@/common/types/components';

const LAST_ROW = 'flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-2';

/** The page is a ticket, and this is the stub that stays in the hand. */
export const SiteFooter = ({ isSignedIn, hasSoundSwitch }: SiteFooterProps) => (
  <footer className="mt-20 [--notch:12px] [--print:var(--color-ink)] [--stock:var(--color-lifted)] [filter:drop-shadow(0_-1px_0_rgb(255_255_255/0.25))] lg:mt-28 lg:[--notch:18px]">
    <div className="ticket-stub">
      <div className="mx-auto max-w-[84rem] px-5 pt-10 pb-8 lg:px-10 lg:pt-16">
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 lg:grid-cols-[1.5fr_1fr_1fr_1fr] lg:gap-12">
          <div className="col-span-full max-w-sm text-mute lg:col-span-1">
            <Logo className="mb-5 h-7 text-ink lg:h-8" />
            <p>
              Every event on Explore sells its tickets on Kataar. So the price is the real one, and
              &quot;Few left&quot; is a count and not a push.
            </p>
          </div>
          {columnsFor(isSignedIn).map(({ title, links }) => (
            <nav key={title} aria-label={title}>
              <h2 className="font-semibold text-mute">{title}</h2>
              <ul className="mt-1">
                {links.map(({ text, href }) => (
                  <li key={text}>
                    <Link href={href} className="site-footer-link">
                      {text}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className={`${LAST_ROW} mt-8 border-t border-line pt-4 text-mute lg:mt-14`}>
          <p>
            Kataar (<span lang="hi">कतार</span>) is Hindi for queue. You have reached the end of
            this one.
          </p>
          {hasSoundSwitch && <SoundSwitch />}
        </div>
      </div>
    </div>
  </footer>
);

/** On an organizer's own pages Kataar stands back. */
export const StoreFooter = ({ name, hasSoundSwitch }: StoreFooterProps) => (
  <footer
    className={`${LAST_ROW} mx-auto w-full max-w-[84rem] px-5 pt-16 pb-8 text-[0.9375rem] text-faint lg:px-10`}
  >
    {/* Whoever is signed in has the switch in their menu */}
    {hasSoundSwitch ? <SoundSwitch /> : <span>{name}</span>}
    {name && (
      <Link
        href={ROUTE.EXPLORE}
        className="flex min-h-11 shrink-0 items-center gap-2.5 hover:text-ink"
      >
        <Mark className="h-5" />
        Ticketing by Kataar
      </Link>
    )}
  </footer>
);

const columnsFor = (isSignedIn: boolean) => [
  {
    title: 'Going out',
    links: [
      { text: 'Find an event', href: ROUTE.EXPLORE },
      { text: 'This weekend', href: ROUTE.THIS_WEEKEND },
      { text: 'Free events', href: ROUTE.FREE_EVENTS },
      {
        text: 'Your tickets',
        href: isSignedIn ? ROUTE.MY_TICKETS : signInPath(null, ROUTE.MY_TICKETS),
      },
      { text: 'How we order events', href: ROUTE.HOW_EXPLORE_WORKS },
    ],
  },
  {
    title: 'Putting on a show',
    links: [
      { text: 'How selling works', href: ROUTE.FOR_ORGANIZERS },
      { text: OPEN_STORE_LABEL, href: openStorePath(isSignedIn) },
      { text: 'Log in as an organizer', href: ROUTE.LOGIN },
      { text: 'API for your software', href: ROUTE.DOCS },
    ],
  },
  { title: 'Kataar', links: [{ text: 'See the code on GitHub', href: SOURCE_CODE_URL }] },
];
