import Link from 'next/link';
import type { CSSProperties } from 'react';
import { TICKET_CODE_SECONDS } from '@kataar/shared';
import { Headline } from '@/common/components/headline';
import { Queue } from '@/common/components/queue';
import { EntryCode, SeatNumbers, TicketObject } from '@/common/components/ticket';
import { Tilt } from '@/common/components/tilt';
import { paletteFor } from '@/common/helpers/poster-seed';
import type { TicketScreenProps } from '@/modules/tickets/types';

export function TicketScreen({ storeSlug, ticket, qr, changesIn, error }: TicketScreenProps) {
  const cancelled = ticket.status === 'cancelled';
  return (
    <div className="ambient" style={{ '--glow': cancelled ? '#3a3340' : paletteFor(ticket.event.id).ground, '--glow-x': '72%' } as CSSProperties}>
      <div className="mx-auto grid max-w-[84rem] gap-10 px-5 pt-19 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-24 lg:px-10 lg:pt-24">
        <div className="max-lg:order-last lg:pt-10">
          <Headline className="max-lg:sr-only">{ticket.event.name}</Headline>
          <p className="max-w-md text-lg leading-snug text-mute lg:mt-10 lg:text-xl">
            {cancelled ? 'This ticket was cancelled and will not open the gate.' : 'Open this page at the gate. The code changes every 30 seconds, so screenshots will not work.'}
          </p>
          <Link href={`/${storeSlug}/tickets`} className="btn mt-7 max-lg:w-full" data-size="small">
            All tickets
          </Link>
        </div>
        <Tilt className="rise mx-auto w-full max-w-[25rem]">
          <TicketObject event={ticket.event} stock={cancelled ? 'void' : 'printed'}>
            <Place ticket={ticket} />
            {cancelled ? <Cancelled /> : <Code qr={qr} changesIn={changesIn} error={error} />}
          </TicketObject>
        </Tilt>
      </div>
    </div>
  );
}

function Place({ ticket }: Pick<TicketScreenProps, 'ticket'>) {
  const { seat, section, ticketType } = ticket;
  return (
    <div className="flex items-end justify-between gap-5">
      <p className="min-w-0 pb-1 leading-tight font-semibold text-balance">
        {section}
        {ticketType !== section && <span className="block opacity-85">{ticketType}</span>}
      </p>
      {seat && <SeatNumbers {...seat} />}
    </div>
  );
}

function Code({ qr, changesIn, error }: Pick<TicketScreenProps, 'qr' | 'changesIn' | 'error'>) {
  if (error) {
    return (
      <div role="alert" className="mt-4 grid aspect-square place-items-center rounded bg-white p-8 text-center text-lg leading-snug font-semibold text-black">
        {error}
      </div>
    );
  }
  return (
    <>
      <div className="mt-4 grid aspect-square place-items-center rounded bg-white text-black">
        {qr ? (
          <EntryCode qr={qr} label="Entry code" className="size-full" />
        ) : (
          <output className="flex items-center gap-3 font-semibold">
            <span aria-hidden className="spinner" />
            Getting your code
          </output>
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
}

function Cancelled() {
  return (
    <div className="grid h-64 place-items-center">
      <p className="stamp display px-5 pt-3 pb-4 text-5xl">Cancelled</p>
    </div>
  );
}
