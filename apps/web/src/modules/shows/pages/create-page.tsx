'use client';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Empty } from '@/common/components/empty';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { FieldsBlank } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { forgetEventName, keptEventName } from '@/common/helpers/named-event';
import { useAccount } from '@/common/hooks/use-account';
import { useLoaded } from '@/common/hooks/use-loaded';
import { comingDates } from '@/modules/shows/helpers/dates';
import { EMPTY_EVENT, leftForPass, passOf } from '@/modules/shows/helpers/event-form';
import { SavedForm } from '@/modules/shows/pages/edit-page';
import { EventWizard } from '@/modules/shows/pages/event-wizard';
import { fetchDates, fetchSetup, fetchVenues } from '@/modules/shows/services/shows-api';

export function CreatePage() {
  const says = useSearchParams();
  const [from, passFor] = [says.get('from'), says.get('passFor')];
  if (!useAccount().can('catalog.write')) return <NoAccess cannot="create events" />;
  if (from !== null) return <SavedForm key={from} copy eventId={from} />;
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
      const [setup, dates, venues] = await Promise.all([fetchSetup(eventId), fetchDates(eventId), fetchVenues()]);
      const venue = venues.find(({ id }) => id === setup.venueId) ?? null;
      return { name: setup.name, venues, hasRoom: venue !== null && leftForPass(setup, venue) !== null, initial: passOf(setup, venue, comingDates({ isPass: false }, dates)) };
    }, [eventId]),
  );
  if (data && !data.hasRoom) {
    return (
      <Page showId={eventId}>
        <Empty as="h1" size="part" line="full" title="No places left for a season pass" action={<ActionLink href={`/dashboard/shows/${eventId}`}>Back to the dates</ActionLink>}>
          Whoever has a pass comes on every date, so a pass needs places that no date sells. Your dates sell all of them. Change a date that is not on sale yet, and sell fewer places of a standing section there. Seats are sold date by date.
        </Empty>
      </Page>
    );
  }
  if (data) return <EventWizard title={`Season pass for ${data.name}`} initial={data.initial} draft={null} passFor={eventId} venues={data.venues} venuesError={null} onRetryVenues={() => undefined} />;
  return (
    <Page showId={eventId}>
      <Waiting what="this series" error={error} onRetry={reload} lead>
        <FieldsBlank fields={3} />
      </Waiting>
    </Page>
  );
}
