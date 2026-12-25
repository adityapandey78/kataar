'use client';
import { useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { EVENT_STATUS, PERMISSION } from '@kataar/shared';
import { Empty } from '@/common/components/empty';
import { Missing } from '@/common/components/missing';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { FieldsBlank } from '@/common/components/panel';
import { Strokes } from '@/common/components/strokes';
import { ActionLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { EMPTY_SIZE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';
import { useAnswer } from '@/common/hooks/use-answer';
import { StepsBar } from '@/modules/shows/components/steps-bar';
import { comingDrafts } from '@/modules/shows/helpers/dates';
import { copyOf, fromSetup, STEP, STEPS } from '@/modules/shows/helpers/event-form';
import { CURRENCY } from '@/modules/shows/helpers/price';
import { EventWizard, HEADINGS, WizardPage } from '@/modules/shows/pages/event-wizard';
import { formQuestion } from '@/modules/shows/services/shows-api';

export const EditPage = ({ eventId }: { eventId: string }) => {
  return useAccount().can(PERMISSION.CATALOG_WRITE) ? (
    <SavedForm eventId={eventId} />
  ) : (
    <NoAccess cannot="change events" />
  );
};

/** The form of an event that exists: of a draft to change it, or of any to make another one like it (`copy`). */
export const SavedForm = ({ eventId, copy = false }: { eventId: string; copy?: boolean }) => {
  const { data, error, reload } = useAnswer(formQuestion(eventId), { fresh: true });
  const does = copy ? 'Copy' : 'Change';
  if (!data) {
    return (
      <Blank eventId={eventId} title={error ? `${does} event` : <BlankTitle does={does} />}>
        <Waiting what="this event" error={error} onRetry={reload} lead>
          <FieldsBlank fields={3} />
        </Waiting>
      </Blank>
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
      <Refused title={setup.name} href={`${ROUTE.EVENTS}/${eventId}`} link="Open the event">
        Its venue and prices can no longer be changed, because it has been put on sale. You can
        still change its date, poster and description on its page, the opening until sales open, and
        every batch of tickets that has not opened.
      </Refused>
    );
  }
  if (setup.ticketTypes.some(({ currency }) => currency !== CURRENCY)) {
    return (
      <Refused title={setup.name} href={`${ROUTE.EVENTS}/${eventId}`} link="Open the event">
        Its prices are not in rupees, and this form only knows rupees. For now it can only be{' '}
        {copy ? 'copied' : 'changed'} through the Kataar API. Nothing has changed.
      </Refused>
    );
  }
  const venue = venues.find(({ id }) => id === setup.venueId) ?? null;
  if (copy) {
    return (
      <Draft
        title={`Copy ${setup.name}`}
        note={COPIED}
        draft={null}
        venues={venues}
        initial={copyOf(setup, venue)}
      />
    );
  }
  return (
    <Draft
      key={eventId}
      title={`Change ${setup.name}`}
      {...{
        draft: setup,
        drafts: dates ? comingDrafts(setup, dates) : 1,
        venues,
        initial: fromSetup(setup, venue),
      }}
    />
  );
};

const COPIED =
  'Everything is filled in as before, but the day. Choose it under "When?", and change whatever else is different this time. The first event stays as it is.';

const BlankTitle = ({ does }: { does: string }) => (
  <>
    {does} <Strokes w="9ch" />
  </>
);

/** Its poster and its steps are known from the address. */
const Blank = ({
  eventId,
  title,
  children,
}: {
  eventId: string;
  title: ReactNode;
  children: ReactNode;
}) => {
  const asked = useSearchParams().get('step');
  const step = STEPS.find((name) => name === asked) ?? STEP.DETAILS;
  return (
    <WizardPage
      title={title}
      seed={eventId}
      bar={<StepsBar step={step} last={STEP.DETAILS} onStep={() => undefined} />}
      heading={HEADINGS[step]}
    >
      {children}
    </WizardPage>
  );
};

/** Everything is there before the form opens, so the venues cannot fail on their own. */
const Draft = (
  props: Pick<
    Parameters<typeof EventWizard>[0],
    'title' | 'note' | 'draft' | 'drafts' | 'venues' | 'initial'
  >,
) => <EventWizard {...props} venuesError={null} onRetryVenues={() => undefined} />;

const Refused = ({
  title,
  children,
  href,
  link,
}: {
  title: string;
  children: ReactNode;
  href: string;
  link: string;
}) => (
  <Page>
    <Empty
      as="h1"
      size={EMPTY_SIZE.PART}
      title={title}
      action={<ActionLink href={href}>{link}</ActionLink>}
    >
      {children}
    </Empty>
  </Page>
);
