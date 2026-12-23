import type { CSSProperties, ReactNode } from 'react';
import { eventDate } from '@/common/helpers/format';
import { paletteFor } from '@/common/helpers/poster-seed';
import type { TicketLine } from '@/common/types/event';
import { Poster } from '@/common/components/poster';

export interface TicketEvent {
  id: string;
  name: string;
  startsAt: string;
  venue: string;
  timezone: string;
}

/** `printed`: on coloured stock. `blank`: held, not paid for yet. `void`: cancelled. */
export type Stock = 'printed' | 'blank' | 'void';

export function stockStyle(eventId: string, stock: Stock): CSSProperties {
  const ink = paletteFor(eventId);
  switch (stock) {
    case 'printed':
      return { '--stock': ink.paper, '--print': ink.dark } as CSSProperties;
    case 'blank':
      return { '--stock': '#242027', '--print': '#f8f3ea' } as CSSProperties;
    case 'void':
      return { '--stock': '#8f8b91', '--print': '#0a090b' } as CSSProperties;
  }
}

/** The product's one hero object. The stub below the perforation is the caller's. */
export function TicketObject({ event, stock, children, className = '' }: { event: TicketEvent; stock: Stock; children: ReactNode; className?: string }) {
  const { weekday, day, month, year, time } = eventDate(event.startsAt, event.timezone);
  return (
    <div className={`ticket ${className}`} style={stockStyle(event.id, stock)}>
      <div className={`ticket-top ${stock === 'printed' ? 'sheen' : ''}`}>
        <Poster strip seed={event.id} className={`h-29 !rounded-none !shadow-none ${stock === 'printed' ? '' : 'opacity-45 grayscale'}`} />
        <div className="px-5 pt-5 pb-5">
          <p className="display text-[2.125rem]">{event.name}</p>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6">
            <Fact term="Date">
              {weekday}, {day} {month} {year}
              <br />
              {time}
            </Fact>
            <Fact term="Venue">{event.venue}</Fact>
          </dl>
        </div>
      </div>
      <div className="ticket-stub px-5 pt-5 pb-7">{children}</div>
    </div>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="label opacity-85">{term}</dt>
      <dd className="mt-0.5 text-[0.9375rem] leading-tight font-semibold">{children}</dd>
    </div>
  );
}

/** The row and seat, large enough for an usher to read at arm's length. */
export function SeatNumbers({ row, number }: { row: string; number: number }) {
  return (
    <dl className="flex shrink-0 gap-5 text-right">
      <Big term="Row" value={row} />
      <Big term="Seat" value={number} />
    </dl>
  );
}

function Big({ term, value }: { term: string; value: string | number }) {
  return (
    <div>
      <dt className="label opacity-85">{term}</dt>
      <dd className="display text-[3.5rem] !leading-[0.85]">{value}</dd>
    </div>
  );
}

/** Modules of white around a QR code; the standard asks for four. */
const QUIET = 4;

export function EntryCode({ qr: { path, size }, label, className }: { qr: { path: string; size: number }; label: string; className: string }) {
  return (
    <svg role="img" aria-label={label} viewBox={`${-QUIET} ${-QUIET} ${size + QUIET * 2} ${size + QUIET * 2}`} shapeRendering="crispEdges" className={className}>
      <path d={path} fill="#000" />
    </svg>
  );
}

/** The section and the kind of ticket, said once where an organizer gave both the same name. */
export const sectionOf = ({ section, ticketType }: { section: string; ticketType: string }) => (section === ticketType ? section : `${section}, ${ticketType}`);

export function placeOf(line: TicketLine): string {
  return line.seat ? `Row ${line.seat.row}, seat ${line.seat.number}` : 'Standing';
}
