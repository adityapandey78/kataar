import type { CSSProperties, ReactNode } from 'react';
import { BlankPoster, Poster } from '@/common/components/poster';
import { Strokes } from '@/common/components/strokes';
import { WhenLines } from '@/common/components/when-lines';
import { TICKET_STOCK, type TicketStock } from '@/common/constants/looks';
import { paletteFor } from '@/common/helpers/poster-seed';
import type { TicketLine } from '@/common/types/event';

export interface TicketEvent {
  id: string;
  name: string;
  startsAt: string;
  endsAt?: string | null;
  doorsAt?: string | null;
  venue: string;
  timezone: string;
}

/** `printed`: on coloured stock. `blank`: held, not paid for yet. `void`: cancelled. */
export type Stock = TicketStock;

/** The page's own colours, which the organizer app has a light set of. */
const BLANK = { '--stock': 'var(--color-lifted)', '--print': 'var(--color-ink)' } as CSSProperties;

export const stockStyle = (eventId: string, stock: Stock): CSSProperties => {
  const ink = paletteFor(eventId);
  switch (stock) {
    case TICKET_STOCK.PRINTED:
      return { '--stock': ink.paper, '--print': ink.dark } as CSSProperties;
    case TICKET_STOCK.UNPAID:
      return BLANK;
    case TICKET_STOCK.CANCELLED:
      return { '--stock': '#8f8b91', '--print': '#0a090b' } as CSSProperties;
  }
};

/** The product's one hero object. The stub below the perforation is the caller's. */
export const TicketObject = ({
  event,
  stock,
  venueTerm,
  children,
  className = '',
}: {
  event: TicketEvent;
  stock: Stock;
  /** Left out: "Venue". */ venueTerm?: string;
  children: ReactNode;
  className?: string;
}) => {
  const printed = stock === TICKET_STOCK.PRINTED;
  return (
    <Paper
      style={stockStyle(event.id, stock)}
      sheen={printed}
      className={className}
      band={
        <Poster
          strip
          seed={event.id}
          className={`${BAND} ${printed ? '' : 'opacity-45 grayscale'}`}
        />
      }
      name={event.name}
      date={<WhenLines event={event} timezone={event.timezone} />}
      venue={event.venue}
      venueTerm={venueTerm}
    >
      {children}
    </Paper>
  );
};

/** A ticket with nothing on it yet. */
export const BlankTicket = ({ children }: { children: ReactNode }) => (
  <Paper
    style={BLANK}
    band={<BlankPoster className={BAND} />}
    name={<Strokes w="5.4em" />}
    date={
      <>
        <Strokes w="14ch" />
        <br />
        <Strokes w="7ch" />
      </>
    }
    venue={<Strokes w="11ch" />}
  >
    {children}
  </Paper>
);

const BAND = 'h-29 !rounded-none !shadow-none';

interface PaperProps {
  style: CSSProperties;
  sheen?: boolean;
  className?: string;
  band: ReactNode;
  name: ReactNode;
  date: ReactNode;
  venue: ReactNode;
  venueTerm?: string;
  /** What stands on the stub. */
  children: ReactNode;
}

const Paper = ({
  style,
  sheen = false,
  className = '',
  band,
  name,
  date,
  venue,
  venueTerm = 'Venue',
  children,
}: PaperProps) => (
  <div className={`ticket ${className}`} style={style}>
    <div className={`ticket-top ${sheen ? 'sheen' : ''}`}>
      {band}
      <div className="px-5 pt-5 pb-5">
        <p className="display text-[2.125rem]">{name}</p>
        <dl className="mt-4 grid grid-cols-[fit-content(62%)_1fr] gap-x-6">
          <Fact term="Date">{date}</Fact>
          <Fact term={venueTerm}>{venue}</Fact>
        </dl>
      </div>
    </div>
    <div className="ticket-stub px-5 pt-5 pb-7">{children}</div>
  </div>
);

const Fact = ({ term, children }: { term: string; children: ReactNode }) => {
  return (
    <div className="min-w-0">
      <dt className="label opacity-85">{term}</dt>
      <dd className="mt-0.5 text-[0.9375rem] leading-tight font-semibold">{children}</dd>
    </div>
  );
};

/** The row and seat, large enough for an usher to read at arm's length. */
export const SeatNumbers = ({ row, number }: { row: ReactNode; number: ReactNode }) => {
  return (
    <dl className="flex shrink-0 gap-5 text-right">
      <Big term="Row" value={row} />
      <Big term="Seat" value={number} />
    </dl>
  );
};

const Big = ({ term, value }: { term: string; value: ReactNode }) => {
  return (
    <div>
      <dt className="label opacity-85">{term}</dt>
      <dd className="display text-[3.5rem] !leading-[0.85]">{value}</dd>
    </div>
  );
};

/** The same place, not known yet. */
export const BlankSeat = () => (
  <SeatNumbers row={<Strokes w="0.9em" />} number={<Strokes w="0.9em" />} />
);

/** Modules of white around a QR code; the standard asks for four. */
const QUIET = 4;

export const EntryCode = ({
  qr: { path, size },
  label,
  className,
}: {
  qr: { path: string; size: number };
  label: string;
  className: string;
}) => {
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`${-QUIET} ${-QUIET} ${size + QUIET * 2} ${size + QUIET * 2}`}
      shapeRendering="crispEdges"
      className={className}
    >
      <path d={path} fill="#000" />
    </svg>
  );
};

/** The section and the kind of ticket, said once where an organizer gave both the same name. */
export const sectionOf = ({ section, ticketType }: { section: string; ticketType: string }) =>
  section === ticketType ? section : `${section}, ${ticketType}`;

export const placeOf = (line: TicketLine): string => {
  return line.seat ? `Row ${line.seat.row}, seat ${line.seat.number}` : 'No fixed seat';
};
