import type { CSSProperties, ReactNode } from 'react';
import { BlankText } from '@/common/components/blank-text';
import { EventTimes } from '@/common/components/event-times';
import { BlankPoster, Poster } from '@/common/components/poster';
import { TICKET_STOCK, type TicketStock } from '@/common/constants/looks';
import { paletteFor } from '@/common/helpers/poster-seed';
import type { TicketPaperProps, TicketEvent } from '@/common/types/components';
import type { TicketLine } from '@/common/types/event';

/** The page's own colours, which the organizer app has a light set of. */
const BLANK_COLOURS = {
  '--stock': 'var(--color-lifted)',
  '--print': 'var(--color-ink)',
} as CSSProperties;

export const ticketColours = (eventId: string, stock: TicketStock): CSSProperties => {
  switch (stock) {
    case TICKET_STOCK.PRINTED: {
      const { paper, dark } = paletteFor(eventId);
      return { '--stock': paper, '--print': dark } as CSSProperties;
    }
    case TICKET_STOCK.UNPAID:
      return BLANK_COLOURS;
    case TICKET_STOCK.CANCELLED:
      return { '--stock': '#8f8b91', '--print': '#0a090b' } as CSSProperties;
  }
};

export const TicketCard = ({
  event,
  stock,
  venueTerm,
  children,
  className = '',
}: {
  event: TicketEvent;
  stock: TicketStock;
  /** Left out: "Venue". */
  venueTerm?: string;
  children: ReactNode;
  className?: string;
}) => {
  const isPrinted = stock === TICKET_STOCK.PRINTED;
  return (
    <TicketPaper
      style={ticketColours(event.id, stock)}
      hasSheen={isPrinted}
      className={className}
      poster={
        <Poster
          strip
          seed={event.id}
          className={`${POSTER_BAND} ${isPrinted ? '' : 'opacity-45 grayscale'}`}
        />
      }
      name={event.name}
      date={<EventTimes event={event} timezone={event.timezone} />}
      venue={event.venue}
      venueTerm={venueTerm}
    >
      {children}
    </TicketPaper>
  );
};

export const BlankTicket = ({ children }: { children: ReactNode }) => (
  <TicketPaper
    style={BLANK_COLOURS}
    poster={<BlankPoster className={POSTER_BAND} />}
    name={<BlankText width="5.4em" />}
    date={
      <>
        <BlankText width="14ch" />
        <br />
        <BlankText width="7ch" />
      </>
    }
    venue={<BlankText width="11ch" />}
  >
    {children}
  </TicketPaper>
);

const POSTER_BAND = 'h-29 !rounded-none !shadow-none';

const TicketPaper = ({
  style,
  hasSheen = false,
  className = '',
  poster,
  name,
  date,
  venue,
  venueTerm = 'Venue',
  children,
}: TicketPaperProps) => (
  <div className={`ticket ${className}`} style={style}>
    <div className={`ticket-top ${hasSheen ? 'sheen' : ''}`}>
      {poster}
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

/** Large enough for an usher to read at arm's length. */
export const SeatNumbers = ({ row, number }: { row: ReactNode; number: ReactNode }) => {
  return (
    <dl className="flex shrink-0 gap-5 text-right">
      <LargeFact term="Row" value={row} />
      <LargeFact term="Seat" value={number} />
    </dl>
  );
};

const LargeFact = ({ term, value }: { term: string; value: ReactNode }) => {
  return (
    <div>
      <dt className="label opacity-85">{term}</dt>
      <dd className="display text-[3.5rem] !leading-[0.85]">{value}</dd>
    </div>
  );
};

export const BlankSeat = () => (
  <SeatNumbers row={<BlankText width="0.9em" />} number={<BlankText width="0.9em" />} />
);

/** Modules of white around a QR code; the standard asks for four. */
const QUIET_ZONE = 4;

export const EntryCode = ({
  qr: { path, size },
  label,
  className,
}: {
  qr: { path: string; size: number };
  label: string;
  className: string;
}) => {
  const fullSize = size + QUIET_ZONE * 2;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${fullSize} ${fullSize}`}
      shapeRendering="crispEdges"
      className={className}
    >
      <path d={path} fill="#000" />
    </svg>
  );
};

export const sectionLabel = ({ section, ticketType }: { section: string; ticketType: string }) =>
  section === ticketType ? section : `${section}, ${ticketType}`;

export const placeLabel = ({ seat }: TicketLine): string =>
  seat ? `Row ${seat.row}, seat ${seat.number}` : 'No fixed seat';
