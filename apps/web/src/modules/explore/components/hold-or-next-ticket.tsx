'use client';
import type { ReactNode } from 'react';
import { TICKET_STATUS } from '@kataar/shared';
import { ButtonLink } from '@/common/components/button';
import { Rupee, Ticket } from '@/common/components/icons';
import { Poster } from '@/common/components/poster';
import { BUTTON_SIZE, BUTTON_TONE } from '@/common/constants/looks';
import { eventDatesText } from '@/common/helpers/event-days';
import { formatCountdown, plural } from '@/common/helpers/format';
import { sortShows } from '@/common/helpers/my-shows';
import { useMyTickets } from '@/common/hooks/use-my-tickets';
import { secondsUntil, useServerTime } from '@/common/hooks/use-server-time';
import type { MyTickets } from '@/common/types/services';

export const HoldOrNextTicket = () => {
  const { data } = useMyTickets(true);
  return data ? <LoadedHoldOrTicket myTickets={data.mine} offset={data.offset} /> : null;
};

const LoadedHoldOrTicket = ({
  myTickets: { holds, tickets },
  offset,
}: {
  myTickets: MyTickets;
  offset: number;
}) => {
  const now = useServerTime(offset);
  const openHold = holds.find(({ expiresAt }) => secondsUntil(expiresAt, now) > 0);
  if (openHold) {
    const isFree = openHold.totalMinor === 0;
    return (
      <SlimCard
        eventId={openHold.event.id}
        title={openHold.event.name}
        detail={
          <>
            {plural(openHold.tickets, 'ticket')} on hold,{' '}
            <span role="timer">{formatCountdown(secondsUntil(openHold.expiresAt, now))}</span>
          </>
        }
      >
        <ButtonLink
          href={`/${openHold.store.slug}/checkout/${openHold.id}`}
          tone={BUTTON_TONE.PRIMARY}
          size={BUTTON_SIZE.SMALL}
        >
          {isFree ? <Ticket /> : <Rupee />}
          {isFree ? 'Get tickets' : 'Finish paying'}
        </ButtonLink>
      </SlimCard>
    );
  }
  const nextShow = sortShows(tickets, now).coming[0];
  const validTicket = nextShow?.tickets.find(({ status }) => status === TICKET_STATUS.VALID);
  if (!nextShow || !validTicket) {
    return null;
  }
  const { event, store } = nextShow;
  return (
    <SlimCard
      eventId={event.id}
      title={`Next: ${event.name}`}
      detail={`${eventDatesText(event, event.timezone, now)}, ${event.venue}`}
    >
      <ButtonLink href={`/${store.slug}/tickets/${validTicket.id}`} size={BUTTON_SIZE.SMALL}>
        <Ticket />
        Show ticket
      </ButtonLink>
    </SlimCard>
  );
};

const SlimCard = ({
  eventId,
  title,
  detail,
  children,
}: {
  eventId: string;
  title: string;
  detail: ReactNode;
  children: ReactNode;
}) => (
  <section
    aria-label="Yours"
    className="rise mt-5 mb-7 flex items-center gap-4 overflow-hidden rounded-xl bg-raised pr-4 shadow-[0_0_0_1px_var(--color-line)] max-sm:flex-wrap max-sm:pr-0 max-sm:pb-4 lg:mt-6"
  >
    <Poster
      strip
      seed={eventId}
      className="h-18 w-28 shrink-0 !rounded-none !shadow-none max-sm:h-10 max-sm:w-full"
    />
    <div className="min-w-0 grow max-sm:basis-40 max-sm:pl-4">
      <p className="truncate font-bold">{title}</p>
      <p className="figures text-[0.9375rem] leading-snug text-mute">{detail}</p>
    </div>
    <div className="shrink-0 max-sm:px-4">{children}</div>
  </section>
);
