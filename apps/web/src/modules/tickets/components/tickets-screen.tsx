import type { ReactNode } from 'react';
import { ButtonLink } from '@/common/components/button';
import { ActionLink } from '@/common/components/text-button';
import { BUTTON_TONE } from '@/common/constants/looks';
import { EventTickets } from '@/modules/tickets/components/event-tickets';
import { NoTickets } from '@/modules/tickets/components/no-tickets';
import { PasskeyOffer } from '@/modules/tickets/components/passkey-offer';
import type { Ticket } from '@/modules/tickets/types';

export const TicketsFrame = ({ children }: { children: ReactNode }) => (
  <div className="mx-auto max-w-[84rem] px-5 pt-28 lg:px-10 lg:pt-36">{children}</div>
);

interface Props {
  storeSlug: string;
  tickets: Ticket[];
  now: number;
  /** Said above them when they could not be asked for again. */
  outdated?: ReactNode;
  onReturned(): Promise<unknown>;
}

export const TicketsScreen = ({ storeSlug, tickets, now, outdated, onReturned }: Props) => {
  const byEvent = [...Map.groupBy(tickets, (ticket) => ticket.event.id).values()];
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
        Bought in another store as well? <ActionLink href="/tickets">All your tickets</ActionLink>
      </p>
      {outdated && <div className="mt-8">{outdated}</div>}
      <PasskeyOffer className="mt-8" />
      <div className="mt-12 grid gap-x-10 gap-y-14 lg:mt-16 lg:grid-cols-2">
        {byEvent.map((group) => (
          <EventTickets
            key={group[0]!.event.id}
            storeSlug={storeSlug}
            tickets={group}
            now={now}
            onReturned={onReturned}
          />
        ))}
      </div>
    </TicketsFrame>
  );
};
