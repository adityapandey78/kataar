'use client';
import { Logo } from '@/common/components/logo';
import { SoundSwitch } from '@/common/components/sound-switch';
import { TextButton } from '@/common/components/text-button';
import { TextLink } from '@/common/components/text-link';
import { DEMO_DOOR, IS_DEMO } from '@/common/constants/demo';
import { ROUTE } from '@/common/constants/routes';
import { SIGNED_OUT } from '@/common/helpers/account-messages';
import { loginPath, signInPath } from '@/common/helpers/sign-in-path';
import { useAction } from '@/common/hooks/use-action';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { accountQuery, signOut } from '@/common/services/account';
import type { Account } from '@/common/types/services';
import { SeatsArt, TicketArt } from '@/modules/landing/components/choice-art';
import { SideChoice } from '@/modules/landing/components/side-choice';
import { VISITOR_SIDE } from '@/modules/landing/constants/sale';
import { findOrganization } from '@/modules/landing/helpers/organization';
import { useDemoEntry } from '@/modules/landing/hooks/use-demo-entry';
import type { DemoPeople } from '@/modules/landing/types/landing';
import type { ContinueLink } from '@/modules/landing/types/pages';
import '@/modules/landing/first-page.css';

/** The only place where buying and selling meet. It asks one question and never answers it for anyone. */
export const FirstPage = ({ demo }: { demo: DemoPeople | null }) => {
  // Drawn as for a stranger, and changed in place once the answer is here. When asking fails, it stays that way.
  const { data } = useApiQuery(accountQuery);
  const account = data ?? null;
  const getDemoEntry = useDemoEntry(demo, account);
  const leaving = useAction();
  const leave = () =>
    void leaving.run(signOut, SIGNED_OUT, { navigate: () => window.location.reload() });

  return (
    <main className="first">
      <p>
        <Logo className="h-7 lg:h-8" />
        <span className="sr-only">Kataar</span>
      </p>
      <h1 className="display first-question">What brings you here?</h1>
      <div className="first-choices">
        <SideChoice
          side={VISITOR_SIDE.BUYER}
          title="I want tickets"
          text="Find something to go to, and keep every ticket in one place."
          art={<TicketArt />}
          ownLink={getBuyerLink(account)}
          isSignedIn={account !== null}
          demo={getDemoEntry(VISITOR_SIDE.BUYER, {
            href: ROUTE.EXPLORE,
            label: 'Enter as Asha, demo buyer',
            note: 'Tickets, a refund and seats on hold are already there.',
          })}
        />
        <SideChoice
          side={VISITOR_SIDE.ORGANIZER}
          title="I run events"
          text="Create events, watch the seats sell, and look after your orders."
          art={<SeatsArt />}
          ownLink={getOrganizerLink(account)}
          isSignedIn={account !== null}
          demo={getDemoEntry(VISITOR_SIDE.ORGANIZER, {
            href: ROUTE.DASHBOARD,
            label: 'Enter as Meera, demo organizer',
            note: 'Owner of Rang Bhavan Presents, with events, orders and money.',
          })}
        />
      </div>
      <div className="first-foot">
        <p>
          New to selling tickets?{' '}
          <TextLink href={ROUTE.FOR_ORGANIZERS}>See what Kataar does for organizers</TextLink>
        </p>
        <SoundSwitch />
        {account && (
          <p className="min-w-0 break-words">
            Signed in as {account.user.email}.{' '}
            <TextButton className="!min-h-0 text-ink" busy={leaving.busy} onClick={leave}>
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

const getBuyerLink = (account: Account | null): ContinueLink => {
  if (IS_DEMO) {
    return { href: DEMO_DOOR.BUYER, label: 'Enter as Asha, demo buyer' };
  }
  if (!account) {
    return { href: signInPath(null, ROUTE.EXPLORE), label: 'Continue as a buyer' };
  }
  return { href: ROUTE.EXPLORE, label: `Continue as ${account.user.name || account.user.email}` };
};

const getOrganizerLink = (account: Account | null): ContinueLink => {
  if (IS_DEMO) {
    return { href: DEMO_DOOR.ORGANIZER, label: 'Enter as Meera, demo organizer' };
  }
  if (!account) {
    return { href: loginPath(ROUTE.DASHBOARD), label: 'Continue as an organizer' };
  }
  const organization = findOrganization(account);
  return organization
    ? { href: ROUTE.DASHBOARD, label: `Open ${organization.name}` }
    : { href: ROUTE.FOR_ORGANIZERS, label: 'Start selling tickets' };
};
