import type { ReactNode } from 'react';
import { ButtonLink } from '@/common/components/button';
import { Ticket } from '@/common/components/icons';
import { TextLink } from '@/common/components/text-link';
import { ROUTE } from '@/common/constants/routes';
import { formerDatesText } from '@/common/helpers/event-days';
import { formatDay, plural } from '@/common/helpers/format';
import { PAGE_STATE, type PageState } from '@/modules/event/constants/page-state';
import type { EventScreenProps } from '@/modules/event/types/event';

export const EventVerdict = ({
  pageState,
  ...props
}: EventScreenProps & { pageState: PageState }) => {
  switch (pageState) {
    case PAGE_STATE.CANCELLED:
      return <Cancelled {...props} />;
    case PAGE_STATE.ENDED:
      return <Ended {...props} />;
    case PAGE_STATE.STOPPED:
      return <Stopped {...props} />;
    case PAGE_STATE.CLOSED:
      return (
        <Verdict
          title="Sales have closed"
          body="No more tickets are sold for this event. One you already have stays valid, and is in My tickets. If you are paying right now, you can still finish."
        />
      );
    case PAGE_STATE.SOLD_OUT:
      return (
        <Verdict
          title="Sold out"
          body="Every place is taken. If one comes back, it shows here by itself, so there is no need to refresh."
        />
      );
    case PAGE_STATE.ON_SALE:
      return null;
  }
};

const Ended = ({ storeSlug, storeName, event, ownedTicketCount }: EventScreenProps) =>
  ownedTicketCount > 0 ? (
    <Verdict
      title="This one is over"
      body={`You had ${plural(ownedTicketCount, 'ticket')}. We hope it was a good one. Your order is under My tickets.`}
    >
      <MyTicketsLink />
    </Verdict>
  ) : (
    <Verdict
      title="This one is over"
      body={`It was ${formerDatesText(event, event.venue.timezone)}, at ${event.venue.name}.`}
    >
      <ButtonLink href={`/${storeSlug}`}>What {storeName} has on</ButtonLink>
    </Verdict>
  );

/** Whoever had tickets is no longer known here as going, so the way to the money stands there for everybody. */
const Cancelled = ({ storeSlug, storeName, event, dates }: EventScreenProps) => {
  const hasOtherDates =
    dates?.series?.dates.some(({ id, cancelled }) => id !== event.id && !cancelled) ?? false;
  const isFree = event.sections.every(({ priceMinor }) => priceMinor === 0);
  const isOneDateOfSeries = event.seriesId !== null && !event.isPass;
  const sentences = [
    'The organizer called it off.',
    !isFree && 'Everyone with a ticket gets all their money back.',
    hasOtherDates && 'The other dates go ahead.',
  ];
  return (
    <Verdict
      title={
        isOneDateOfSeries
          ? `${formatDay(event.startsAt, event.venue.timezone)} is cancelled`
          : 'This event is cancelled'
      }
      body={sentences.filter(Boolean).join(' ')}
    >
      {hasOtherDates ? (
        <ButtonLink href={`/${storeSlug}/series/${event.seriesId}`}>See the other dates</ButtonLink>
      ) : (
        <ButtonLink href={`/${storeSlug}`}>What {storeName} has on</ButtonLink>
      )}
      {!isFree && (
        <p className="mt-6 text-mute">
          Had a ticket? <TextLink href={ROUTE.MY_TICKETS}>See where your money is</TextLink>
        </p>
      )}
    </Verdict>
  );
};

/** Neither why nor who is to blame: while we are not sure, we accuse nobody. */
const Stopped = ({ event, ownedTickets, email }: EventScreenProps) => {
  if (ownedTickets) {
    const { length: ticketCount } = ownedTickets.lines;
    return (
      <Verdict
        title="We are checking this event"
        body={`You have ${plural(ticketCount, 'ticket')}. ${ticketCount === 1 ? 'It stays' : 'They stay'} in My tickets, and the money of this event is not paid to the organizer until this is settled. Please do not set out before you hear from us. We write to ${email}.`}
      >
        <MyTicketsLink />
      </Verdict>
    );
  }
  const { city } = event.venue;
  return (
    <Verdict
      title="You cannot buy tickets here right now"
      body="Kataar has stopped the sales of this event while we check something with the organizer."
    >
      <ButtonLink href={city ? `${ROUTE.EXPLORE}?${new URLSearchParams({ city })}` : ROUTE.EXPLORE}>
        See what&apos;s on{city && ` in ${city}`}
      </ButtonLink>
    </Verdict>
  );
};

const MyTicketsLink = () => (
  <ButtonLink href={ROUTE.MY_TICKETS}>
    <Ticket />
    My tickets
  </ButtonLink>
);

const Verdict = ({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children?: ReactNode;
}) => (
  <div className="mt-12">
    <h2 className="display text-5xl lg:text-6xl">{title}</h2>
    <output className="mt-4 block max-w-lg text-lg text-mute">{body}</output>
    {children && <div className="mt-6">{children}</div>}
  </div>
);
