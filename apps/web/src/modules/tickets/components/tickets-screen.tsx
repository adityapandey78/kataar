import Link from 'next/link';
import { Button, ButtonLink } from '@/common/components/button';
import { Poster } from '@/common/components/poster';
import { Queue } from '@/common/components/queue';
import { placeOf, stockStyle } from '@/common/components/ticket';
import { formatDayTime } from '@/common/helpers/format';
import type { Ticket } from '@/modules/tickets/types';
import type { TicketsScreenProps } from '@/modules/tickets/types';

export function TicketsScreen({ storeSlug, tickets, offerPasskey, onAddPasskey }: TicketsScreenProps) {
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
      {offerPasskey && (
        <aside className="mt-10 flex flex-wrap items-center justify-between gap-x-10 gap-y-4 border-y border-line py-5">
          <p className="max-w-xl leading-snug">
            <strong className="font-bold">Skip the email code next time.</strong> <span className="text-mute">Add a passkey and sign in with your face, fingerprint or phone PIN.</span>
          </p>
          <Button size="small" onClick={onAddPasskey}>
            Add a passkey
          </Button>
        </aside>
      )}
      <div className="mt-12 grid gap-x-10 gap-y-14 lg:mt-16 lg:grid-cols-2">
        {byEvent.map((group) => (
          <EventTickets key={group[0]!.event.id} storeSlug={storeSlug} tickets={group} />
        ))}
      </div>
    </div>
  );
}

function EventTickets({ storeSlug, tickets }: { storeSlug: string; tickets: Ticket[] }) {
  const { event } = tickets[0]!;
  return (
    <section>
      <h2 className="text-2xl leading-tight font-bold tracking-[-0.02em]">{event.name}</h2>
      <p className="mt-1 mb-5 text-mute">
        {formatDayTime(event.startsAt, event.timezone)}
        <br />
        {event.venue}
      </p>
      <ul className="grid gap-3">
        {tickets.map((ticket) => (
          <li key={ticket.id}>
            <Stub href={`/${storeSlug}/tickets/${ticket.id}`} ticket={ticket} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Stub({ href, ticket }: { href: string; ticket: Ticket }) {
  const cancelled = ticket.status === 'cancelled';
  return (
    <Link href={href} className="stub-link block" style={stockStyle(ticket.event.id, cancelled ? 'void' : 'printed')}>
      <span className="stub">
        <Poster strip seed={ticket.event.id} className={`!rounded-none !shadow-none ${cancelled ? 'grayscale' : ''}`} />
        <span className="flex min-w-0 items-center justify-between gap-3 py-5 pr-5 pl-6">
          <span className="min-w-0">
            <span className="block text-[0.9375rem] leading-tight font-semibold">
              {ticket.seat ? `${ticket.section}, ${ticket.ticketType}` : ticket.ticketType}
            </span>
            <span className={`display mt-1.5 block text-[1.75rem] lg:text-4xl ${cancelled ? 'line-through decoration-2' : ''}`}>{ticket.seat ? placeOf(ticket) : ticket.section}</span>
          </span>
          {cancelled ? <span className="stamp label shrink-0 px-2 py-1">Cancelled</span> : <span className="shrink-0 font-bold underline decoration-2 underline-offset-4 max-lg:sr-only">Show code</span>}
        </span>
      </span>
    </Link>
  );
}
