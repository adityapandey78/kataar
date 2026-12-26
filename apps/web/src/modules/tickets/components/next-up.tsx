import Link from 'next/link';
import { TICKET_STATUS } from '@kataar/shared';
import { ButtonLink } from '@/common/components/button';
import { Headline } from '@/common/components/headline';
import { Code } from '@/common/components/icons';
import { placeLabel, TicketCard } from '@/common/components/ticket';
import { Tilt } from '@/common/components/tilt';
import { BUTTON_TONE, TICKET_STOCK } from '@/common/constants/looks';
import { plural } from '@/common/helpers/format';
import { howSoon } from '@/common/helpers/my-shows';
import type { MyShow } from '@/common/types/helpers';
import type { MyTicket } from '@/common/types/services';
import { MovedNotice } from '@/modules/tickets/components/moved-notice';
import { TicketPlace } from '@/modules/tickets/components/ticket-place';
import { TicketStubs } from '@/modules/tickets/components/ticket-stubs';

export const NextUp = ({
  show: { store, event, tickets },
  now,
  onReturned,
}: {
  show: MyShow;
  now: number;
  onReturned(): Promise<unknown>;
}) => {
  const validTickets = tickets.filter(({ status }) => status === TICKET_STATUS.VALID);
  const firstTicket = validTickets[0]!;
  const otherTickets = tickets.filter((ticket) => ticket !== firstTicket);
  const ticketHref = `/${store.slug}/tickets/${firstTicket.id}`;
  return (
    <section
      aria-label="Next up"
      className="grid gap-x-24 gap-y-9 lg:grid-cols-[minmax(0,1fr)_25rem]"
    >
      <div className="contents lg:block lg:pt-4">
        <div>
          <Headline as="h2" max={17}>
            {howSoon(event.startsAt, now, event.timezone)}
          </Headline>
          <p className="mt-4 text-xl leading-snug font-bold lg:mt-7 lg:text-2xl">{event.name}</p>
          <p className="text-lg text-mute">
            {plural(validTickets.length, 'ticket')}, from {store.name}
          </p>
        </div>
        <div className="max-lg:order-last lg:mt-9">
          <ButtonLink href={ticketHref} tone={BUTTON_TONE.PRIMARY} className="max-lg:w-full">
            <Code />
            Show code
          </ButtonLink>
          <div className="mt-9 max-w-xl empty:hidden">
            <MovedNotice
              storeSlug={store.slug}
              tickets={tickets}
              now={now}
              onReturned={onReturned}
            />
          </div>
          {otherTickets.length > 0 && (
            <div className="mt-9 max-w-xl">
              <h3 className="mb-4 text-lg font-bold">Also for this event</h3>
              <TicketStubs storeSlug={store.slug} tickets={otherTickets} />
            </div>
          )}
        </div>
      </div>
      <LinkedTicket ticket={firstTicket} href={ticketHref} />
    </section>
  );
};

const LinkedTicket = ({ ticket, href }: { ticket: MyTicket; href: string }) => (
  <Tilt className="rise mx-auto w-full max-w-[25rem]">
    {/* The button beside it does the same, for the keyboard */}
    <Link
      href={href}
      tabIndex={-1}
      aria-label={`Show the code for ${ticket.event.name}, ${placeLabel(ticket)}`}
      className="block"
    >
      <TicketCard event={ticket.event} stock={TICKET_STOCK.PRINTED}>
        <TicketPlace ticket={ticket} />
      </TicketCard>
    </Link>
  </Tilt>
);
