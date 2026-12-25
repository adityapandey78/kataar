'use client';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { FieldsBlank } from '@/common/components/panel';
import { Waiting } from '@/common/components/waiting';
import { forgetEventName, keptEventName } from '@/common/helpers/named-event';
import { useAccount } from '@/common/hooks/use-account';
import { useLoaded } from '@/common/hooks/use-loaded';
import { EMPTY_EVENT, passOf } from '@/modules/shows/helpers/event-form';
import { EventWizard } from '@/modules/shows/pages/event-wizard';
import { fetchDates, fetchSetup, fetchVenues } from '@/modules/shows/services/shows-api';

export function CreatePage() {
  const passFor = useSearchParams().get('passFor');
  if (!useAccount().can('catalog.write')) return <NoAccess cannot="create events" />;
  return passFor === null ? <Create /> : <CreatePass key={passFor} eventId={passFor} />;
}

function Create() {
  const { data: venues, error, reload } = useLoaded(fetchVenues);
  const [initial] = useState(() => ({ ...EMPTY_EVENT, name: keptEventName() }));
  useEffect(forgetEventName, []);
  return <EventWizard title="Create event" initial={initial} draft={null} venues={venues} venuesError={error} onRetryVenues={reload} />;
}

/** One ticket for all dates of a series. It begins like one of them. */
function CreatePass({ eventId }: { eventId: string }) {
  const { data, error, reload } = useLoaded(
    useCallback(async () => {
      const [setup, { shows }, venues] = await Promise.all([fetchSetup(eventId), fetchDates(eventId), fetchVenues()]);
      const venue = venues.find(({ id }) => id === setup.venueId) ?? null;
      return { name: setup.name, venues, initial: passOf(setup, venue, shows.filter(({ isPass }) => !isPass)) };
    }, [eventId]),
  );
  if (data) return <EventWizard title={`Season pass for ${data.name}`} initial={data.initial} draft={null} passFor={eventId} venues={data.venues} venuesError={null} onRetryVenues={() => undefined} />;
  return (
    <Page showId={eventId}>
      <Waiting what="this series" error={error} onRetry={reload} lead>
        <FieldsBlank fields={3} />
      </Waiting>
    </Page>
  );
}
