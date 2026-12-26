import Link from 'next/link';
import { BlankText } from '@/common/components/blank-text';
import { Rows } from '@/common/components/panel';
import { BlankPoster, Poster } from '@/common/components/poster';
import { ROUTE } from '@/common/constants/routes';
import { formatDay, formatMoney, plural } from '@/common/helpers/format';
import type { ShowMoney } from '@/modules/money/types/components';

const ROW_GRID = 'grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-4 py-3.5';
const EVENT_NAME = 'display block text-[1.375rem] !leading-[1.05] lg:text-[1.625rem]';

export const MoneyByEvent = ({ shows }: { shows: ShowMoney[] }) => (
  <Rows>
    {shows.map((show) => (
      <li key={`${show.event.id}:${show.currency}`}>
        <ShowMoneyRow show={show} />
      </li>
    ))}
  </Rows>
);

const ShowMoneyRow = ({ show }: { show: ShowMoney }) => {
  const { event, tickets, currency, salesMinor, refundedMinor, yoursMinor } = show;
  const takenMinor = show.feeMinor + show.gstMinor;
  return (
    <Link href={`${ROUTE.EVENTS}/${event.id}`} className={`row-link ${ROW_GRID}`}>
      <Poster seed={event.id} className="aspect-[4/5] w-full" />
      <span className="min-w-0">
        <span className={EVENT_NAME}>{event.name}</span>
        <span className="mt-1 block text-mute">
          {formatDay(event.startsAt, event.timezone)}
          {tickets !== undefined && `, ${plural(tickets, 'ticket')}`}
        </span>
        <span className="figures mt-0.5 block text-mute max-md:hidden">
          {formatMoney(salesMinor, currency)} sold
          {refundedMinor > 0 && `, ${formatMoney(refundedMinor, currency)} refunded`}
          {takenMinor > 0 && `, ${formatMoney(takenMinor, currency)} fee and GST`}
        </span>
      </span>
      <span className="figures text-right text-lg font-bold lg:text-xl">
        {formatMoney(yoursMinor, currency)}
        <span className="block text-[0.9375rem] font-normal text-mute">yours</span>
      </span>
    </Link>
  );
};

const NAME_WIDTHS = ['7em', '4.5em', '6em', '5em'];

export const BlankMoneyByEvent = ({ rows }: { rows: number }) => (
  <Rows>
    {Array.from({ length: rows }, (_, row) => (
      <li key={row} className={ROW_GRID}>
        <BlankPoster bare className="aspect-[4/5] w-full" />
        <span className="min-w-0">
          <span className={EVENT_NAME}>
            <BlankText width={NAME_WIDTHS[row % NAME_WIDTHS.length]} />
          </span>
          <span className="mt-1 block text-mute">
            <BlankText width="11ch" />
          </span>
          <span className="mt-0.5 block text-mute max-md:hidden">
            <BlankText width="26ch" />
          </span>
        </span>
        <span className="text-right text-lg font-bold lg:text-xl">
          <BlankText width="6ch" />
          <span className="block text-[0.9375rem] font-normal text-mute">yours</span>
        </span>
      </li>
    ))}
  </Rows>
);
