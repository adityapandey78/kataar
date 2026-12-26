import type { CSSProperties } from 'react';
import { placeLabel, TicketCard } from '@/common/components/ticket';
import { DIMMED_GLOW, TICKET_STOCK } from '@/common/constants/looks';
import { LAST_MINUTE_SECONDS } from '@/common/constants/time';
import { plural } from '@/common/helpers/format';
import { paletteFor } from '@/common/helpers/poster-seed';
import type { TicketLine } from '@/common/types/event';
import { CheckoutOutcome } from '@/modules/checkout/components/checkout-outcome';
import { PaymentPanel } from '@/modules/checkout/components/payment-panel';
import { CHECKOUT_STATE } from '@/modules/checkout/constants/checkout';
import { hasNoTickets, isPayable } from '@/modules/checkout/helpers/checkout-state';
import type { CheckoutScreenProps } from '@/modules/checkout/types/components';

const LAST_MINUTE_GLOW = '#8a1240';

export const CheckoutScreen = (props: CheckoutScreenProps) => {
  const { event, tickets, state, secondsLeft } = props;
  const isConfirmed = state === CHECKOUT_STATE.CONFIRMED;
  const isLastMinute = isPayable(state) && secondsLeft <= LAST_MINUTE_SECONDS;
  const glow = glowFor(isConfirmed, isLastMinute, event.id);
  return (
    <div className="ambient" style={{ '--glow': glow, '--glow-x': '72%' } as CSSProperties}>
      <div className="mx-auto grid max-w-[84rem] gap-10 px-5 pt-24 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-24 lg:px-10 lg:pt-32">
        {isPayable(state) ? <PaymentPanel {...props} /> : <CheckoutOutcome {...props} />}
        <div className={hasNoTickets(state) ? 'max-lg:hidden' : ''}>
          <div
            aria-hidden
            className="relative z-10 -mx-2 h-3.5 rounded-full bg-[#030204] shadow-[inset_0_2px_3px_#000,0_1px_0_rgb(255_255_255/.3),0_0_0_1px_rgb(255_255_255/.12)]"
          />
          <div className="-mt-1.5 [clip-path:inset(0_-5rem_-6rem)]">
            <TicketCard
              key={isConfirmed ? 'printed' : 'held'}
              event={{ ...event, venue: event.venue.name, timezone: event.venue.timezone }}
              stock={isConfirmed ? TICKET_STOCK.PRINTED : TICKET_STOCK.UNPAID}
              className={isConfirmed ? 'print' : ''}
            >
              <TicketsBySection tickets={tickets} />
            </TicketCard>
          </div>
        </div>
      </div>
    </div>
  );
};

const glowFor = (isConfirmed: boolean, isLastMinute: boolean, eventId: string): string => {
  if (isConfirmed) {
    return paletteFor(eventId).a;
  }
  return isLastMinute ? LAST_MINUTE_GLOW : DIMMED_GLOW;
};

const TicketsBySection = ({ tickets }: { tickets: TicketLine[] }) => (
  <ul className="grid gap-3.5">
    {[...Map.groupBy(tickets, ({ section }) => section)].map(([section, sectionTickets]) => (
      <li key={section} className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="leading-tight font-semibold opacity-85">{section}</p>
          {[...new Set(sectionTickets.map(placeLabel))].map((place) => (
            <p key={place} className="text-lg leading-tight font-bold">
              {place}
            </p>
          ))}
        </div>
        <p className="shrink-0 font-bold">{plural(sectionTickets.length, 'ticket')}</p>
      </li>
    ))}
  </ul>
);
