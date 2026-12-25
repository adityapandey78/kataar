'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PERMISSION } from '@kataar/shared';
import { Empty } from '@/common/components/empty';
import { Missing } from '@/common/components/missing';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { FieldsBlank } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { EMPTY_REASON, EMPTY_SIZE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { forgetEventName, keptEventName } from '@/common/helpers/named-event';
import { useAccount } from '@/common/hooks/use-account';
import { useAnswer } from '@/common/hooks/use-answer';
import { comingDates } from '@/modules/shows/helpers/dates';
import { EMPTY_EVENT, leftForPass, passOf } from '@/modules/shows/helpers/event-form';
import { SavedForm } from '@/modules/shows/pages/edit-page';
import { EventWizard } from '@/modules/shows/pages/event-wizard';
import { formQuestion, venuesQuestion } from '@/modules/shows/services/shows-api';

export const CreatePage = () => {
  const says = useSearchParams();
  const [from, passFor] = [says.get('from'), says.get('passFor')];
  if (!useAccount().can(PERMISSION.CATALOG_WRITE)) {
    return <NoAccess cannot="create events" />;
  }
  if (from !== null) {
    return <SavedForm key={from} copy eventId={from} />;
  }
  return passFor === null ? <Create /> : <CreatePass key={passFor} eventId={passFor} />;
};

const Create = () => {
  const { data: venues, error, reload } = useAnswer(venuesQuestion);
  const [initial] = useState(() => ({ ...EMPTY_EVENT, name: keptEventName() }));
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

/** One ticket for all dates of a series. It begins like one of them. */
const CreatePass = ({ eventId }: { eventId: string }) => {
  const { data, error, reload } = useAnswer(formQuestion(eventId), { fresh: true });
  if (!data) {
    return (
      <Page showId={eventId}>
        <Waiting what="this series" error={error} onRetry={reload} lead>
          <FieldsBlank fields={3} />
        </Waiting>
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
  if (venue === null || leftForPass(setup, venue) === null) {
    return (
      <Page showId={eventId}>
        <Empty
          as="h1"
          size={EMPTY_SIZE.PART}
          line={EMPTY_REASON.ALL_DONE}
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
      initial={passOf(setup, venue, comingDates({ isPass: false }, dates))}
      draft={null}
      passFor={eventId}
      venues={venues}
      venuesError={null}
      onRetryVenues={() => undefined}
    />
  );
};
