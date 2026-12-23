import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { BlankSeat, BlankTicket, SeatNumbers, type Stock, TicketObject } from '@/common/components/ticket';

export default { title: 'Tickets' } satisfies Meta;

const EVENT = { id: 'midnight', name: 'Midnight Qawwali', startsAt: '2027-01-16T15:30:00.000Z', timezone: 'Asia/Kolkata', venue: 'Rang Bhavan' };
const STOCKS: { stock: Stock; says: string }[] = [
  { stock: 'printed', says: 'Lower Stand' },
  { stock: 'blank', says: 'Held for you' },
  { stock: 'void', says: 'Cancelled' },
];

export const Tickets: StoryObj = {
  render: () => (
    <div className="grid items-start gap-10 sm:grid-cols-2 lg:grid-cols-4">
      {STOCKS.map(({ stock, says }) => (
        <TicketObject key={stock} event={EVENT} stock={stock}>
          <div className="flex items-end justify-between gap-4">
            <p className="font-bold">{says}</p>
            <SeatNumbers row="C" number="12" />
          </div>
        </TicketObject>
      ))}
      <BlankTicket>
        <BlankSeat />
      </BlankTicket>
    </div>
  ),
};
