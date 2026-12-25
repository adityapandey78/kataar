'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/common/components/button';
import { SoundSwitch } from '@/common/components/sound-switch';
import { TextButton } from '@/common/components/text-button';
import { TextLink } from '@/common/components/text-link';
import { SIGNED_IN, SIGNED_OUT } from '@/common/helpers/account-says';
import { explainAuth } from '@/common/helpers/auth-message';
import { loginPath, signInPath } from '@/common/helpers/sign-in-path';
import { useAction } from '@/common/hooks/use-action';
import { useAnswer } from '@/common/hooks/use-answer';
import {
  type Account,
  accountQuestion,
  signInWithPassword,
  signOut,
} from '@/common/services/account';
import { SeatsArt, TicketArt } from '@/modules/landing/components/choice-art';
import { VISITOR_SIDE, type VisitorSide } from '@/modules/landing/constants/sale';
import type { DemoPeople } from '@/modules/landing/types';
import '@/modules/landing/first-page.css';

interface Way {
  href: string;
  label: string;
}

const EXPLORE = '/explore';
const OFFICE = '/dashboard';

const buyerWay = (account: Account | null): Way => {
  if (!account) {
    return { href: signInPath(null, EXPLORE), label: 'Continue as a buyer' };
  }
  return { href: EXPLORE, label: `Continue as ${account.user.name || account.user.email}` };
};

const organizerWay = (account: Account | null): Way => {
  if (!account) {
    return { href: loginPath(OFFICE), label: 'Continue as an organizer' };
  }
  const organization = account.active ?? account.organizations[0];
  return organization
    ? { href: OFFICE, label: `Open ${organization.name}` }
    : { href: '/organizers', label: 'Start selling tickets' };
};

/** The only place where buying and selling meet. It asks one question and never answers it for anyone. */
export const FirstPage = ({ demo }: { demo: DemoPeople | null }) => {
  // Drawn as for a stranger, and changed in place once the answer is here. When asking fails, it stays that way.
  const { data } = useAnswer(accountQuestion);
  const account = data ?? null;
  const entering = useAction(explainAuth);
  const leaving = useAction();

  const enter = (email: string, password: string, href: string) =>
    // Afresh, so nothing on the next page remembers being someone else
    void entering.run(() => signInWithPassword(email, password).then(() => email), SIGNED_IN, {
      button: email,
      leave: () => window.location.assign(href),
    });
  const demoEntry = (email: string, label: string, note: string, href: string): DemoEntry | null =>
    demo && {
      label,
      note,
      isMe: account?.user.email === email,
      href,
      busy: entering.busy && entering.pressed === email,
      disabled: entering.busy,
      error: entering.pressed === email ? entering.error : null,
      onEnter: () => enter(email, demo.password, href),
    };

  return (
    <main className="first">
      <p className="display text-[1.75rem] leading-none lg:text-[2rem]">Kataar</p>
      <h1 className="display first-question">What brings you here?</h1>
      <div className="first-choices">
        <Choice
          side={VISITOR_SIDE.BUYER}
          title="I want tickets"
          text="Find something to go to, and keep every ticket in one place."
          art={<TicketArt />}
          way={buyerWay(account)}
          signedIn={account !== null}
          demo={
            demo &&
            demoEntry(
              demo.buyer,
              'Enter as Asha, demo buyer',
              'Tickets, a refund and seats on hold are already there.',
              EXPLORE,
            )
          }
        />
        <Choice
          side={VISITOR_SIDE.ORGANIZER}
          title="I run events"
          text="Create events, watch the seats sell, and look after your orders."
          art={<SeatsArt />}
          way={organizerWay(account)}
          signedIn={account !== null}
          demo={
            demo &&
            demoEntry(
              demo.organizer,
              'Enter as Meera, demo organizer',
              'Owner of Rang Bhavan Presents, with events, orders and money.',
              OFFICE,
            )
          }
        />
      </div>
      <div className="first-foot">
        <p>
          New to selling tickets?{' '}
          <TextLink href="/organizers">See what Kataar does for organizers</TextLink>
        </p>
        <SoundSwitch />
        {account && (
          <p className="min-w-0 break-words">
            Signed in as {account.user.email}.{' '}
            <TextButton
              className="!min-h-0 text-ink"
              busy={leaving.busy}
              onClick={() =>
                void leaving.run(signOut, SIGNED_OUT, { leave: () => window.location.reload() })
              }
            >
              Sign out
            </TextButton>
            {leaving.error && (
              <span role="alert" className="block text-alert">
                {leaving.error}
              </span>
            )}
          </p>
        )}
      </div>
    </main>
  );
};

interface DemoEntry {
  label: string;
  note: string;
  href: string;
  /** Already signed in as this person, so there is only a page to open. */
  isMe: boolean;
  busy: boolean;
  disabled: boolean;
  error: string | null;
  onEnter(): void;
}

interface ChoiceProps {
  side: VisitorSide;
  title: string;
  text: string;
  art: ReactNode;
  way: Way;
  signedIn: boolean;
  demo: DemoEntry | null;
}

/** One large target: its button reaches over all of it. */
const Choice = ({ side, title, text, art, way, signedIn, demo }: ChoiceProps) => {
  return (
    <section aria-labelledby={`first-${side}`} className="first-choice" data-side={side}>
      <div aria-hidden className="first-art">
        {art}
      </div>
      <div className="first-words">
        <h2
          id={`first-${side}`}
          className="display text-[2.125rem] lg:text-[clamp(3rem,4.6vw,4.75rem)]"
        >
          {title}
        </h2>
        <p className="first-text">{text}</p>
      </div>
      <div className="first-ways">
        {demo ? <DemoWays demo={demo} way={way} signedIn={signedIn} /> : <Go way={way} />}
      </div>
    </section>
  );
};

const Go = ({ way: { href, label } }: { way: Way }) => (
  <Link href={href} className="btn first-go">
    <span className="truncate py-1">{label}</span>
  </Link>
);

const DemoWays = ({ demo, way, signedIn }: { demo: DemoEntry; way: Way; signedIn: boolean }) => {
  return (
    <>
      {demo.isMe ? (
        <Go way={demo} />
      ) : (
        <Button
          className="first-go"
          busy={demo.busy}
          disabled={demo.disabled}
          onClick={demo.onEnter}
        >
          {demo.label}
        </Button>
      )}
      {demo.error && (
        <p role="alert" className="mt-3 font-bold">
          {demo.error}
        </p>
      )}
      <p className="mt-3 text-[0.9375rem] leading-snug">{demo.note}</p>
      {demo.isMe ? (
        // Keeps the two titles on one line where they stand side by side
        <div className="h-9 max-lg:hidden" />
      ) : (
        <TextLink
          href={way.href}
          className="relative z-10 -mb-2 inline-flex min-h-11 max-w-full items-center"
        >
          <span className="truncate">{signedIn ? way.label : 'Use my own email'}</span>
        </TextLink>
      )}
    </>
  );
};
