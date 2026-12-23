import { ButtonLink } from '@/common/components/button';
import { Queue } from '@/common/components/queue';
import { ActionLink } from '@/common/components/text-button';
import { EventTickets } from '@/modules/tickets/components/event-tickets';
import { PasskeyOffer } from '@/modules/tickets/components/passkey-offer';
import type { Ticket } from '@/modules/tickets/types';

export function TicketsScreen({ storeSlug, tickets }: { storeSlug: string; tickets: Ticket[] }) {
  const byEvent = [...Map.groupBy(tickets, (ticket) => ticket.event.id).values()];
  return (
    <div className="mx-auto max-w-[84rem] px-5 pt-28 lg:px-10 lg:pt-36">
      <h1 className="display text-[clamp(3.75rem,10vw,9rem)]">{tickets.length === 0 ? 'No tickets yet' : 'Your tickets'}</h1>
      {tickets.length === 0 && (
        <div className="mt-8 max-w-md">
          <Queue total={40} left={0} className="mb-8 text-mute" />
          <p className="mb-8 text-lg text-mute">When you buy one it lands here, with the code that gets you through the gate.</p>
          <ButtonLink href={`/${storeSlug}`} tone="rani">
            See what is on
          </ButtonLink>
        </div>
      )}
      <p className="mt-6 text-lg text-mute">
        Bought in another store as well? <ActionLink href="/tickets">All your tickets</ActionLink>
      </p>
      <PasskeyOffer className="mt-8" />
      <div className="mt-12 grid gap-x-10 gap-y-14 lg:mt-16 lg:grid-cols-2">
        {byEvent.map((group) => (
          <EventTickets key={group[0]!.event.id} storeSlug={storeSlug} tickets={group} />
        ))}
      </div>
    </div>
  );
}
