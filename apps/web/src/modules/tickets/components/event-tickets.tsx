import { eventDatesText } from '@/common/helpers/event-days';
import { MovedNotice } from '@/modules/tickets/components/moved-notice';
import { TicketStubs } from '@/modules/tickets/components/ticket-stubs';
import type { EventTicketsProps } from '@/modules/tickets/types/components';

export const EventTickets = ({
  storeSlug,
  storeName,
  tickets,
  now,
  isPast = false,
  as: Heading = 'h2',
  onReturned,
}: EventTicketsProps) => {
  const { event } = tickets[0]!;
  return (
    <section>
      <Heading className="text-2xl leading-tight font-bold tracking-[-0.02em]">
        {event.name}
      </Heading>
      <p className="mt-1 mb-5 text-mute">
        {eventDatesText(event, event.timezone, now)}
        <br />
        {event.venue}
        {storeName && `, sold by ${storeName}`}
      </p>
      {!isPast && (
        <div className="mb-5 empty:hidden">
          <MovedNotice storeSlug={storeSlug} tickets={tickets} now={now} onReturned={onReturned} />
        </div>
      )}
      <TicketStubs storeSlug={storeSlug} tickets={tickets} isPast={isPast} />
    </section>
  );
};
