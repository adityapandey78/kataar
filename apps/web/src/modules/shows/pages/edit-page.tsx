'use client';
import { useCallback } from 'react';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { PageStatus } from '@/common/components/page-status';
import { PageTitle } from '@/common/components/page-title';
import { ActionLink } from '@/common/components/text-button';
import { useAccount } from '@/common/hooks/use-account';
import { useLoaded } from '@/common/hooks/use-loaded';
import { orNull } from '@/common/services/api';
import { CURRENCY, fromSetup } from '@/modules/shows/helpers/event-form';
import { EventWizard } from '@/modules/shows/pages/event-wizard';
import { fetchSetup, fetchVenues } from '@/modules/shows/services/shows-api';

export function EditPage({ eventId }: { eventId: string }) {
  return useAccount().can('catalog.write') ? <Edit eventId={eventId} /> : <NoAccess cannot="change events" />;
}

function Edit({ eventId }: { eventId: string }) {
  const { data, error } = useLoaded(
    useCallback(async () => {
      const [setup, venues] = await Promise.all([orNull(fetchSetup(eventId)), fetchVenues()]);
      return { setup, venues };
    }, [eventId]),
  );
  if (!data) return <PageStatus error={error} />;
  const { setup, venues } = data;
  if (!setup) {
    return (
      <Refused title="Nothing here" href="/dashboard/shows" link="All events">
        We could not find this event.
      </Refused>
    );
  }
  if (setup.status !== 'draft') {
    return (
      <Refused title={setup.name} href={`/dashboard/shows/${eventId}`} link="Open the event">
        This event is on sale, so it can no longer be changed here.
      </Refused>
    );
  }
  if (setup.ticketTypes.some(({ currency }) => currency !== CURRENCY)) {
    return (
      <Refused title={setup.name} href={`/dashboard/shows/${eventId}`} link="Open the event">
        This event is not priced in rupees, so it can only be changed through the Kataar API for now.
      </Refused>
    );
  }
  const initial = fromSetup(setup, venues.find(({ id }) => id === setup.venueId) ?? null);
  return <Draft key={eventId} title={`Change ${setup.name}`} {...{ draft: setup, venues, initial }} />;
}

/** Everything is there before the form opens, so the venues cannot fail on their own. */
const Draft = (props: Pick<Parameters<typeof EventWizard>[0], 'title' | 'draft' | 'venues' | 'initial'>) => <EventWizard {...props} venuesError={null} onRetryVenues={() => undefined} />;

const Refused = ({ title, children, href, link }: { title: string; children: string; href: string; link: string }) => (
  <Page>
    <PageTitle>{title}</PageTitle>
    <p className="mb-4 text-lg">{children}</p>
    <ActionLink href={href}>{link}</ActionLink>
  </Page>
);
