'use client';
import { useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { EVENT_STATUS, PERMISSION } from '@kataar/shared';
import { BlankText } from '@/common/components/blank-text';
import { Empty } from '@/common/components/empty';
import { Missing } from '@/common/components/missing';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { BlankFields } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { LoadingOrError } from '@/common/components/waiting';
import { CURRENCY } from '@/common/constants/currency';
import { EMPTY_SIZE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { StepsBar } from '@/modules/shows/components/steps-bar';
import { STEP_HEADINGS, WizardPage } from '@/modules/shows/components/wizard-page';
import { STEP, STEPS } from '@/modules/shows/constants/wizard-step';
import { countComingDrafts } from '@/modules/shows/helpers/coming-dates';
import { copyEventForm } from '@/modules/shows/helpers/event-copies';
import { toEventForm } from '@/modules/shows/helpers/event-form';
import { EventWizard } from '@/modules/shows/pages/event-wizard';
import { formQuery } from '@/modules/shows/services/shows-api';
import type { Setup } from '@/modules/shows/types/services';

export const EditPage = ({ eventId }: { eventId: string }) =>
  useAccount().can(PERMISSION.CATALOG_WRITE) ? (
    <SavedForm eventId={eventId} />
  ) : (
    <NoAccess cannot="change events" />
  );

export const SavedForm = ({ eventId, copy = false }: { eventId: string; copy?: boolean }) => {
  const { data, error, reload } = useApiQuery(formQuery(eventId), { skipCache: true });
  const verb = copy ? 'Copy' : 'Change';
  if (!data) {
    return (
      <BlankWizard eventId={eventId} title={error ? `${verb} event` : <BlankTitle verb={verb} />}>
        <LoadingOrError what="this event" error={error} onRetry={reload} isMain>
          <BlankFields fields={3} />
        </LoadingOrError>
      </BlankWizard>
    );
  }
  const { setup, dates, venues } = data;
  if (!setup) {
    return (
      <Page>
        <Missing what="event" href={ROUTE.EVENTS}>
          All events
        </Missing>
      </Page>
    );
  }
  if (!copy && setup.status !== EVENT_STATUS.DRAFT) {
    return (
      <Refused setup={setup}>
        Its venue and prices can no longer be changed, because it has been put on sale. You can
        still change its date, poster and description on its page, the opening until sales open, and
        every batch of tickets that has not opened.
      </Refused>
    );
  }
  if (setup.ticketTypes.some(({ currency }) => currency !== CURRENCY)) {
    return (
      <Refused setup={setup}>
        Its prices are not in rupees, and this form only knows rupees. For now it can only be{' '}
        {copy ? 'copied' : 'changed'} through the Kataar API. Nothing has changed.
      </Refused>
    );
  }
  const venue = venues.find(({ id }) => id === setup.venueId) ?? null;
  if (copy) {
    return (
      <EventWizard
        title={`Copy ${setup.name}`}
        note={COPY_NOTE}
        draft={null}
        venues={venues}
        initial={copyEventForm(setup, venue)}
      />
    );
  }
  return (
    <EventWizard
      key={eventId}
      title={`Change ${setup.name}`}
      draft={setup}
      draftCount={dates ? countComingDrafts(setup, dates) : 1}
      venues={venues}
      initial={toEventForm(setup, venue)}
    />
  );
};

const COPY_NOTE =
  'Everything is filled in as before, but the day. Choose it under "When?", and change whatever else is different this time. The first event stays as it is.';

const BlankTitle = ({ verb }: { verb: string }) => (
  <>
    {verb} <BlankText width="9ch" />
  </>
);

const BlankWizard = ({
  eventId,
  title,
  children,
}: {
  eventId: string;
  title: ReactNode;
  children: ReactNode;
}) => {
  const requestedStep = useSearchParams().get('step');
  const step = STEPS.find((name) => name === requestedStep) ?? STEP.DETAILS;
  return (
    <WizardPage
      title={title}
      seed={eventId}
      bar={<StepsBar step={step} lastStep={STEP.DETAILS} onStep={() => undefined} />}
      heading={STEP_HEADINGS[step]}
    >
      {children}
    </WizardPage>
  );
};

const Refused = ({ setup, children }: { setup: Setup; children: ReactNode }) => (
  <Page>
    <Empty
      as="h1"
      size={EMPTY_SIZE.PART}
      title={setup.name}
      action={<ActionLink href={`${ROUTE.EVENTS}/${setup.id}`}>Open the event</ActionLink>}
    >
      {children}
    </Empty>
  </Page>
);
