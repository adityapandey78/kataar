import { ButtonLink } from '@/common/components/button';
import { ActionLink } from '@/common/components/text-button';
import { BUTTON_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { EventTickets } from '@/modules/tickets/components/event-tickets';
import { NoTickets } from '@/modules/tickets/components/no-tickets';
import { PasskeyOffer } from '@/modules/tickets/components/passkey-offer';
import { TicketsFrame } from '@/modules/tickets/components/tickets-frame';
import type { StoreTicketsScreenProps } from '@/modules/tickets/types/components';

export const StoreTicketsScreen = ({
  storeSlug,
  tickets,
  now,
  reloadError,
  onReturned,
}: StoreTicketsScreenProps) => {
  const ticketsByEvent = Map.groupBy(tickets, ({ event }) => event.id);
  return (
    <TicketsFrame>
      {tickets.length > 0 ? (
        <h1 className="display text-[clamp(3.75rem,10vw,9rem)]">Your tickets</h1>
      ) : (
        <NoTickets
          title="No tickets from this store yet"
          action={
            <ButtonLink href={`/${storeSlug}`} tone={BUTTON_TONE.PRIMARY}>
              See what this store has on
            </ButtonLink>
          }
        >
          When you buy one, it lands here with its entry code.
        </NoTickets>
      )}
      <p className="mt-6 text-lg text-mute">
        Bought in another store as well?{' '}
        <ActionLink href={ROUTE.MY_TICKETS}>All your tickets</ActionLink>
      </p>
      {reloadError && <div className="mt-8">{reloadError}</div>}
      <PasskeyOffer className="mt-8" />
      <div className="mt-12 grid gap-x-10 gap-y-14 lg:mt-16 lg:grid-cols-2">
        {[...ticketsByEvent].map(([eventId, eventTickets]) => (
          <EventTickets
            key={eventId}
            storeSlug={storeSlug}
            tickets={eventTickets}
            now={now}
            onReturned={onReturned}
          />
        ))}
      </div>
    </TicketsFrame>
  );
};
