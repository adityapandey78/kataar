'use client';
import type { ReactNode } from 'react';
import { TICKET_STATUS } from '@kataar/shared';
import { ButtonLink } from '@/common/components/button';
import { Rupee, Ticket } from '@/common/components/icons';
import { Poster } from '@/common/components/poster';
import { BUTTON_SIZE, BUTTON_TONE } from '@/common/constants/looks';
import { eventDays } from '@/common/helpers/event-days';
import { formatCountdown, plural } from '@/common/helpers/format';
import { sortShows } from '@/common/helpers/my-shows';
import { useMyTickets } from '@/common/hooks/use-my-tickets';
import { secondsUntil, useServerTime } from '@/common/hooks/use-server-time';
import type { MyTickets } from '@/common/services/my-tickets';

/** The one thing of their own a person may be looking for. An extra: when it does not load, nobody is told. */
export const Yours = () => {
  const { data } = useMyTickets(true);
  return data ? <Row mine={data.mine} offset={data.offset} /> : null;
};

const Row = ({ mine: { holds, tickets }, offset }: { mine: MyTickets; offset: number }) => {
  const now = useServerTime(offset);
  const hold = holds.find(({ expiresAt }) => secondsUntil(expiresAt, now) > 0);
  if (hold) {
    return (
      <Slim
        eventId={hold.event.id}
        title={hold.event.name}
        detail={
          <>
            {plural(hold.tickets, 'ticket')} on hold,{' '}
            <span role="timer">{formatCountdown(secondsUntil(hold.expiresAt, now))}</span>
          </>
        }
      >
        <ButtonLink
          href={`/${hold.store.slug}/checkout/${hold.id}`}
          tone={BUTTON_TONE.PRIMARY}
          size={BUTTON_SIZE.SMALL}
        >
          {hold.totalMinor === 0 ? <Ticket /> : <Rupee />}
          {hold.totalMinor === 0 ? 'Get tickets' : 'Finish paying'}
        </ButtonLink>
      </Slim>
    );
  }
  const next = sortShows(tickets, now).coming[0];
  const ticket = next?.tickets.find(({ status }) => status === TICKET_STATUS.VALID);
  if (!next || !ticket) {
    return null;
  }
  const { event, store } = next;
  return (
    <Slim
      eventId={event.id}
      title={`Next: ${event.name}`}
      detail={`${eventDays(event, event.timezone, now)}, ${event.venue}`}
    >
      <ButtonLink href={`/${store.slug}/tickets/${ticket.id}`} size={BUTTON_SIZE.SMALL}>
        <Ticket />
        Show ticket
      </ButtonLink>
    </Slim>
  );
};

const Slim = ({
  eventId,
  title,
  detail,
  children,
}: {
  eventId: string;
  title: string;
  detail: ReactNode;
  children: ReactNode;
}) => {
  return (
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
};
