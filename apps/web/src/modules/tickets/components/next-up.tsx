import Link from 'next/link';
import { TICKET_STATUS } from '@kataar/shared';
import { ButtonLink } from '@/common/components/button';
import { Headline } from '@/common/components/headline';
import { Code } from '@/common/components/icons';
import { placeOf, SeatNumbers, TicketObject } from '@/common/components/ticket';
import { Tilt } from '@/common/components/tilt';
import { BUTTON_TONE, TICKET_STOCK } from '@/common/constants/looks';
import { plural } from '@/common/helpers/format';
import type { MyShow } from '@/common/helpers/my-shows';
import { Stubs } from '@/modules/tickets/components/event-tickets';
import { MovedNotice } from '@/modules/tickets/components/moved-notice';

/** The next night out: how far away it is, and the ticket itself. */
export const NextUp = ({
  show: { store, event, tickets },
  soon,
  now,
  onReturned,
}: {
  show: MyShow;
  soon: string;
  now: number;
  onReturned(): Promise<unknown>;
}) => {
  const first = tickets.find(({ status }) => status === TICKET_STATUS.VALID)!;
  const others = tickets.filter((ticket) => ticket !== first);
  const href = `/${store.slug}/tickets/${first.id}`;
  return (
    <section
      aria-label="Next up"
      className="grid gap-x-24 gap-y-9 lg:grid-cols-[minmax(0,1fr)_25rem]"
    >
      <div className="contents lg:block lg:pt-4">
        <div>
          <Headline as="h2" max={17}>
            {soon}
          </Headline>
          <p className="mt-4 text-xl leading-snug font-bold lg:mt-7 lg:text-2xl">{event.name}</p>
          <p className="text-lg text-mute">
            {plural(
              tickets.filter(({ status }) => status === TICKET_STATUS.VALID).length,
              'ticket',
            )}
            , from {store.name}
          </p>
        </div>
        <div className="max-lg:order-last lg:mt-9">
          <ButtonLink href={href} tone={BUTTON_TONE.PRIMARY} className="max-lg:w-full">
            <Code />
            Show code
          </ButtonLink>
          <div className="mt-9 max-w-xl empty:hidden">
            <MovedNotice storeSlug={store.slug} {...{ tickets, now, onReturned }} />
          </div>
          {others.length > 0 && (
            <div className="mt-9 max-w-xl">
              <h3 className="mb-4 text-lg font-bold">Also for this event</h3>
              <Stubs storeSlug={store.slug} tickets={others} />
            </div>
          )}
        </div>
      </div>
      <Tilt className="rise mx-auto w-full max-w-[25rem]">
        {/* The button beside it does the same, for the keyboard */}
        <Link
          href={href}
          tabIndex={-1}
          aria-label={`Show the code for ${event.name}, ${placeOf(first)}`}
          className="block"
        >
          <TicketObject event={event} stock={TICKET_STOCK.PRINTED}>
            <div className="flex items-end justify-between gap-5">
              <p className="min-w-0 pb-1 leading-tight font-semibold text-balance">
                {first.section}
                {first.ticketType !== first.section && (
                  <span className="block opacity-85">{first.ticketType}</span>
                )}
              </p>
              {first.seat && <SeatNumbers {...first.seat} />}
            </div>
          </TicketObject>
        </Link>
      </Tilt>
    </section>
  );
};
