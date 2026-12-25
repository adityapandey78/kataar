'use client';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useCallback } from 'react';
import { Empty } from '@/common/components/empty';
import { Missing } from '@/common/components/missing';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { FieldsBlank } from '@/common/components/panel';
import { Strokes } from '@/common/components/strokes';
import { ActionLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { useAccount } from '@/common/hooks/use-account';
import { useLoaded } from '@/common/hooks/use-loaded';
import { orNull } from '@/common/services/api';
import { StepsBar } from '@/modules/shows/components/steps-bar';
import { CURRENCY, fromSetup, STEPS } from '@/modules/shows/helpers/event-form';
import { EventWizard, HEADINGS, WizardPage } from '@/modules/shows/pages/event-wizard';
import { comingDrafts } from '@/modules/shows/helpers/dates';
import { fetchDates, fetchSetup, fetchVenues } from '@/modules/shows/services/shows-api';

export function EditPage({ eventId }: { eventId: string }) {
  return useAccount().can('catalog.write') ? <Edit eventId={eventId} /> : <NoAccess cannot="change events" />;
}

function Edit({ eventId }: { eventId: string }) {
  const { data, error, reload } = useLoaded(
    useCallback(async () => {
      const [setup, venues, dates] = await Promise.all([orNull(fetchSetup(eventId)), fetchVenues(), orNull(fetchDates(eventId))]);
      return { setup, venues, drafts: setup && dates ? comingDrafts(setup, dates) : 1 };
    }, [eventId]),
  );
  if (!data) {
    return (
      <Blank eventId={eventId} title={error ? 'Change event' : <BlankTitle />}>
        <Waiting what="this event" error={error} onRetry={reload} lead>
          <FieldsBlank fields={3} />
        </Waiting>
      </Blank>
    );
  }
  const { setup, venues, drafts } = data;
  if (!setup) {
    return (
      <Page>
        <Missing what="event" href="/dashboard/shows">
          All events
        </Missing>
      </Page>
    );
  }
  if (setup.status !== 'draft') {
    return (
      <Refused title={setup.name} href={`/dashboard/shows/${eventId}`} link="Open the event">
        Its date, venue and prices can no longer be changed, because it has been put on sale. You can still change the poster and the description, and the opening until sales open.
      </Refused>
    );
  }
  if (setup.ticketTypes.some(({ currency }) => currency !== CURRENCY)) {
    return (
      <Refused title={setup.name} href={`/dashboard/shows/${eventId}`} link="Open the event">
        Its prices are not in rupees, and this form only knows rupees. For now it can only be changed through the Kataar API. Nothing has changed.
      </Refused>
    );
  }
  const initial = fromSetup(setup, venues.find(({ id }) => id === setup.venueId) ?? null);
  return <Draft key={eventId} title={`Change ${setup.name}`} {...{ draft: setup, drafts, venues, initial }} />;
}

const BlankTitle = () => (
  <>
    Change <Strokes w="9ch" />
  </>
);

/** Its poster and its steps are known from the address. */
function Blank({ eventId, title, children }: { eventId: string; title: ReactNode; children: ReactNode }) {
  const asked = useSearchParams().get('step');
  const step = STEPS.find((name) => name === asked) ?? 'details';
  return (
    <WizardPage
      title={title}
      seed={eventId}
      bar={<StepsBar step={step} last="details" onStep={() => undefined} />}
      heading={HEADINGS[step]}
    >
      {children}
    </WizardPage>
  );
}

/** Everything is there before the form opens, so the venues cannot fail on their own. */
const Draft = (props: Pick<Parameters<typeof EventWizard>[0], 'title' | 'draft' | 'drafts' | 'venues' | 'initial'>) => <EventWizard {...props} venuesError={null} onRetryVenues={() => undefined} />;

const Refused = ({ title, children, href, link }: { title: string; children: string; href: string; link: string }) => (
  <Page>
    <Empty as="h1" size="part" title={title} action={<ActionLink href={href}>{link}</ActionLink>}>
      {children}
    </Empty>
  </Page>
);
