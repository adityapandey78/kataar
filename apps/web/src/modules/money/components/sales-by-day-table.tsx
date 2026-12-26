import { formatCount, formatMoney, formatCalendarDay } from '@/common/helpers/format';
import type { Report } from '@/modules/money/types/services';

export const SalesByDayTable = ({ days }: { days: Report['days'] }) => {
  return (
    <details className="border-y border-line">
      <summary className="min-h-11 cursor-pointer py-3.5 text-lg font-bold">Every day</summary>
      <table className="figures mb-4 w-full text-right">
        <thead className="text-mute">
          <tr>
            <th scope="col" className="py-2 text-left font-normal">
              Day
            </th>
            <th scope="col" className="font-normal">
              Tickets
            </th>
            <th scope="col" className="font-normal">
              Sold
            </th>
            <th scope="col" className="font-normal">
              Refunded
            </th>
          </tr>
        </thead>
        <tbody>
          {days.map(({ day, currency, tickets, salesMinor, refundedMinor }) => (
            <tr key={`${day} ${currency}`} className="border-t border-line">
              <th scope="row" className="py-2 text-left font-normal">
                {formatCalendarDay(day)}
              </th>
              <td>{formatCount(tickets)}</td>
              <td>{formatMoney(salesMinor, currency)}</td>
              <td>{formatMoney(refundedMinor, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
};
