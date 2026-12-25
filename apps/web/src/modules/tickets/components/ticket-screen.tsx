import Link from 'next/link';
import type { CSSProperties } from 'react';
import { addressLine, TICKET_CODE_SECONDS, TICKET_STATUS } from '@kataar/shared';
import { AddToCalendar } from '@/common/components/add-to-calendar';
import { BlankHeadline, Headline } from '@/common/components/headline';
import { MapsLink } from '@/common/components/maps-link';
import { Queue } from '@/common/components/queue';
import { Strokes } from '@/common/components/strokes';
import { TextLink } from '@/common/components/text-link';
import { BlankTicket, EntryCode, SeatNumbers, TicketObject } from '@/common/components/ticket';
import { Tilt } from '@/common/components/tilt';
import { Loading } from '@/common/components/waiting';
import { LOADER_BOX, TICKET_STOCK } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { paletteFor } from '@/common/helpers/poster-seed';
import { venueTerm } from '@/common/helpers/visit-words';
import { MovedNotice } from '@/modules/tickets/components/moved-notice';
import { OnTheDay } from '@/modules/tickets/components/on-the-day';
import { BlankPlace } from '@/modules/tickets/components/tickets-blank';
import { wayIn } from '@/modules/tickets/helpers/way-in';
import type { TicketScreenProps } from '@/modules/tickets/types/tickets';

const COLUMNS = 'grid gap-10 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-24';

export const TicketScreen = ({
  storeSlug,
  ticket,
  order,
  now,
  onReturned,
  over,
  qr,
  changesIn,
  error,
}: TicketScreenProps) => {
  const cancelled = ticket.status === TICKET_STATUS.CANCELLED;
  const used = cancelled || over;
  return (
    // Nothing may lie over the code while somebody holds it up
    <div
      data-quiet={!used || undefined}
      className="ambient"
      style={
        {
          '--glow': used ? '#3a3340' : paletteFor(ticket.event.id).ground,
          '--glow-x': '72%',
        } as CSSProperties
      }
    >
      <div className={`mx-auto max-w-[84rem] px-5 pt-19 lg:px-10 lg:pt-24 ${COLUMNS}`}>
        <div className="max-lg:order-last lg:pt-10">
          <Headline className="max-lg:sr-only">{ticket.event.name}</Headline>
          <p className="max-w-md text-lg leading-snug text-mute lg:mt-10 lg:text-xl">
            {wordsFor(cancelled, over, ticket.event.cancelled)}
            {ticket.event.cancelled && (
              <>
                {' '}
                <TextLink href={ROUTE.MY_TICKETS}>See where your money is</TextLink>
              </>
            )}
          </p>
          {!used && (
            <>
              <WayIn ticket={ticket} />
              <OnTheDay event={ticket.event} />
              <div className="mt-7 max-w-md empty:hidden">
                <MovedNotice {...{ storeSlug, now, onReturned }} tickets={order} />
              </div>
              {!ticket.event.isPass && (
                <AddToCalendar
                  event={ticket.event}
                  path={`/${storeSlug}/events/${ticket.event.id}`}
                />
              )}
            </>
          )}
          <Link href={`/${storeSlug}/tickets`} className="btn mt-7 max-lg:w-full" data-size="small">
            All tickets
          </Link>
        </div>
        <Tilt className="rise mx-auto w-full max-w-[25rem]">
          <TicketObject
            event={ticket.event}
            stock={used ? TICKET_STOCK.CANCELLED : TICKET_STOCK.PRINTED}
            venueTerm={venueTerm(ticket.event)}
          >
            <Place ticket={ticket} />
            {used ? (
              <Stamp>{cancelled ? 'Cancelled' : 'Over'}</Stamp>
            ) : (
              <Code qr={qr} changesIn={changesIn} error={error} />
            )}
          </TicketObject>
        </Tilt>
      </div>
    </div>
  );
};

const wordsFor = (cancelled: boolean, over: boolean, isEventOff: boolean): string => {
  if (isEventOff) {
    return 'The organizer has cancelled this event, so this ticket will not open the gate. If you paid for it, you get all your money back.';
  }
  if (cancelled) {
    return 'This ticket was cancelled and will not open the gate.';
  }
  if (over) {
    return 'This one is over. We hope it was a good one.';
  }
  return 'Open this page at the gate. The code changes every 30 seconds, so screenshots will not work.';
};

/** To the buyer's own gate, where the organizer said which one it is. */
const WayIn = ({ ticket: { gate, event } }: Pick<TicketScreenProps, 'ticket'>) => {
  return (
    <div className="mt-7 max-w-md border-t border-line pt-4">
      <p className="text-xl font-bold break-words">
        {gate ? `Enter by ${gate.name}` : event.venue}
      </p>
      {gate?.note && <p className="break-words">{gate.note}</p>}
      <p className="break-words text-mute">{addressLine(event)}</p>
      <MapsLink {...wayIn({ gate, event })} />
    </div>
  );
};

/** Nothing on it could be taken for a code, not even from afar. */
export const BlankTicketScreen = () => (
  // One ticket hangs higher than the lists of them, whose frame this stands in
  <div className={`-mt-9 lg:-mt-12 ${COLUMNS}`}>
    <div className="max-lg:hidden lg:pt-10">
      <BlankHeadline />
      <p className="max-w-md text-xl leading-snug text-mute lg:mt-10">
        <Strokes w="92%" />
        <br />
        <Strokes w="70%" />
      </p>
    </div>
    <div className="mx-auto w-full max-w-[25rem]">
      <BlankTicket>
        <BlankPlace />
        <div className="mt-4 aspect-square rounded bg-white/5" />
      </BlankTicket>
    </div>
  </div>
);

const Place = ({ ticket }: Pick<TicketScreenProps, 'ticket'>) => {
  const { seat, section, ticketType, gate } = ticket;
  return (
    <div className="flex items-end justify-between gap-5">
      <p className="min-w-0 pb-1 leading-tight font-semibold text-balance">
        {section}
        {ticketType !== section && <span className="block opacity-85">{ticketType}</span>}
        {gate && <span className="block break-words">{gate.name}</span>}
      </p>
      {seat && <SeatNumbers {...seat} />}
    </div>
  );
};

const Code = ({ qr, changesIn, error }: Pick<TicketScreenProps, 'qr' | 'changesIn' | 'error'>) => {
  if (error) {
    return (
      <div
        role="alert"
        className="mt-4 grid aspect-square place-items-center rounded bg-white p-8 text-center text-lg leading-snug font-semibold text-black"
      >
        {error}
      </div>
    );
  }
  return (
    <>
      <div className="relative mt-4 aspect-square rounded bg-white text-black">
        {qr ? (
          <EntryCode qr={qr} label="Entry code" className="size-full" />
        ) : (
          <Loading what="your code" box={LOADER_BOX.CODE} />
        )}
      </div>
      {qr && (
        <div className="mt-4">
          <Queue total={TICKET_CODE_SECONDS} left={changesIn} className="!h-3.5" />
          <p className="figures mt-2 text-[0.9375rem] font-semibold">New code in {changesIn} s</p>
        </div>
      )}
    </>
  );
};

const Stamp = ({ children }: { children: string }) => {
  return (
    <div className="grid h-64 place-items-center">
      <p className="stamp display px-5 pt-3 pb-4 text-5xl">{children}</p>
    </div>
  );
};
