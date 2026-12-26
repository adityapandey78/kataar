'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PERMISSION } from '@kataar/shared';
import { Empty } from '@/common/components/empty';
import { Missing } from '@/common/components/missing';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { BlankFields } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { LoadingOrError } from '@/common/components/waiting';
import { EMPTY_REASON, EMPTY_SIZE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { forgetEventName, readEventName } from '@/common/helpers/event-name-storage';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { findComingDates } from '@/modules/shows/helpers/coming-dates';
import { createSeasonPassForm, getPlacesLeftForPass } from '@/modules/shows/helpers/event-copies';
import { EMPTY_EVENT } from '@/modules/shows/helpers/event-form';
import { SavedForm } from '@/modules/shows/pages/edit-page';
import { EventWizard } from '@/modules/shows/pages/event-wizard';
import { formQuery } from '@/modules/shows/services/shows-api';
import { venuesQuery } from '@/modules/shows/services/venues-api';

export const CreatePage = () => {
  const params = useSearchParams();
  const copyOf = params.get('from');
  const passFor = params.get('passFor');
  if (!useAccount().can(PERMISSION.CATALOG_WRITE)) {
    return <NoAccess cannot="create events" />;
  }
  if (copyOf !== null) {
    return <SavedForm key={copyOf} copy eventId={copyOf} />;
  }
  return passFor === null ? <NewEvent /> : <CreatePass key={passFor} eventId={passFor} />;
};

const NewEvent = () => {
  const { data: venues, error, reload } = useApiQuery(venuesQuery);
  const [initial] = useState(() => ({ ...EMPTY_EVENT, name: readEventName() }));
  useEffect(forgetEventName, []);
  return (
    <EventWizard
      title="Create event"
      initial={initial}
      draft={null}
      venues={venues}
      venuesError={error}
      onRetryVenues={reload}
    />
  );
};

const CreatePass = ({ eventId }: { eventId: string }) => {
  const { data, error, reload } = useApiQuery(formQuery(eventId), { skipCache: true });
  if (!data) {
    return (
      <Page showId={eventId}>
        <LoadingOrError what="this series" error={error} onRetry={reload} isMain>
          <BlankFields fields={3} />
        </LoadingOrError>
      </Page>
    );
  }
  const { setup, dates, venues } = data;
  if (!setup || !dates) {
    return (
      <Page>
        <Missing what="event" href={ROUTE.EVENTS}>
          All events
        </Missing>
      </Page>
    );
  }
  const venue = venues.find(({ id }) => id === setup.venueId) ?? null;
  if (venue === null || getPlacesLeftForPass(setup, venue) === null) {
    return (
      <Page showId={eventId}>
        <Empty
          as="h1"
          size={EMPTY_SIZE.PART}
          reason={EMPTY_REASON.ALL_DONE}
          title="No places left for a season pass"
          action={<ActionLink href={`${ROUTE.EVENTS}/${eventId}`}>Back to the dates</ActionLink>}
        >
          Whoever has a pass comes on every date, so a pass needs places that no date sells. Your
          dates sell all of them. Change a date that is not on sale yet, and sell fewer places of a
          standing section there. Seats are sold date by date.
        </Empty>
      </Page>
    );
  }
  return (
    <EventWizard
      title={`Season pass for ${setup.name}`}
      initial={createSeasonPassForm(setup, venue, findComingDates({ isPass: false }, dates))}
      draft={null}
      passFor={eventId}
      venues={venues}
    />
  );
};
