import Link from 'next/link';
import { addressLine, TICKET_STATUS } from '@kataar/shared';
import { AddToCalendar } from '@/common/components/add-to-calendar';
import { EventGlow } from '@/common/components/event-glow';
import { Headline } from '@/common/components/headline';
import { MapsLink } from '@/common/components/maps-link';
import { TextLink } from '@/common/components/text-link';
import { TicketCard } from '@/common/components/ticket';
import { Tilt } from '@/common/components/tilt';
import { BUTTON_SIZE, TICKET_STOCK } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { venueTerm } from '@/common/helpers/visit-text';
import { TICKET_COLUMNS } from '@/modules/tickets/components/blank-ticket-screen';
import { LiveEntryCode } from '@/modules/tickets/components/live-entry-code';
import { MovedNotice } from '@/modules/tickets/components/moved-notice';
import { OnTheDay } from '@/modules/tickets/components/on-the-day';
import { TicketPlace } from '@/modules/tickets/components/ticket-place';
import { entranceDirections } from '@/modules/tickets/helpers/entrance-directions';
import type { TicketScreenProps } from '@/modules/tickets/types/components';

export const TicketScreen = (props: TicketScreenProps) => {
  const { storeSlug, ticket, isOver, code } = props;
  const { event, gate } = ticket;
  const isCancelled = ticket.status === TICKET_STATUS.CANCELLED;
  const isUsable = !isCancelled && !isOver;
  return (
    // Quiet, because nothing may lie over the code while somebody holds it up
    <EventGlow eventId={isUsable ? event.id : undefined} isQuiet={isUsable}>
      <div className={`mx-auto max-w-[84rem] px-5 pt-19 lg:px-10 lg:pt-24 ${TICKET_COLUMNS}`}>
        <div className="max-lg:order-last lg:pt-10">
          <Headline className="max-lg:sr-only">{event.name}</Headline>
          <p className="max-w-md text-lg leading-snug text-mute lg:mt-10 lg:text-xl">
            {ticketStateText(event.cancelled, isCancelled, isOver)}
            {event.cancelled && (
              <>
                {' '}
                <TextLink href={ROUTE.MY_TICKETS}>See where your money is</TextLink>
              </>
            )}
          </p>
          {isUsable && <BeforeTheEvent {...props} />}
          <Link
            href={`/${storeSlug}/tickets`}
            className="btn mt-7 max-lg:w-full"
            data-size={BUTTON_SIZE.SMALL}
          >
            All tickets
          </Link>
        </div>
        <Tilt className="rise mx-auto w-full max-w-[25rem]">
          <TicketCard
            event={event}
            stock={isUsable ? TICKET_STOCK.PRINTED : TICKET_STOCK.CANCELLED}
            venueTerm={venueTerm(event)}
          >
            <TicketPlace ticket={ticket}>
              {gate && <span className="block break-words">{gate.name}</span>}
            </TicketPlace>
            {isUsable ? (
              <LiveEntryCode code={code} />
            ) : (
              <Stamp>{isCancelled ? 'Cancelled' : 'Over'}</Stamp>
            )}
          </TicketCard>
        </Tilt>
      </div>
    </EventGlow>
  );
};

const ticketStateText = (
  isEventCancelled: boolean,
  isTicketCancelled: boolean,
  isOver: boolean,
): string => {
  if (isEventCancelled) {
    return 'The organizer has cancelled this event, so this ticket will not open the gate. If you paid for it, you get all your money back.';
  }
  if (isTicketCancelled) {
    return 'This ticket was cancelled and will not open the gate.';
  }
  if (isOver) {
    return 'This one is over. We hope it was a good one.';
  }
  return 'Open this page at the gate. The code changes every 30 seconds, so screenshots will not work.';
};

const BeforeTheEvent = ({
  storeSlug,
  ticket,
  orderTickets,
  now,
  onReturned,
}: TicketScreenProps) => {
  const { event } = ticket;
  return (
    <>
      <Entrance ticket={ticket} />
      <OnTheDay event={event} />
      <div className="mt-7 max-w-md empty:hidden">
        <MovedNotice
          storeSlug={storeSlug}
          tickets={orderTickets}
          now={now}
          onReturned={onReturned}
        />
      </div>
      {!event.isPass && <AddToCalendar event={event} path={`/${storeSlug}/events/${event.id}`} />}
    </>
  );
};

const Entrance = ({ ticket: { gate, event } }: Pick<TicketScreenProps, 'ticket'>) => (
  <div className="mt-7 max-w-md border-t border-line pt-4">
    <p className="text-xl font-bold break-words">{gate ? `Enter by ${gate.name}` : event.venue}</p>
    {gate?.note && <p className="break-words">{gate.note}</p>}
    <p className="break-words text-mute">{addressLine(event)}</p>
    <MapsLink {...entranceDirections({ gate, event })} />
  </div>
);

const Stamp = ({ children }: { children: string }) => (
  <div className="grid h-64 place-items-center">
    <p className="stamp display px-5 pt-3 pb-4 text-5xl">{children}</p>
  </div>
);
