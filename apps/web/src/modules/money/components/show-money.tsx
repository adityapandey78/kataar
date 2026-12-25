import Link from 'next/link';
import { BlankPoster, Poster } from '@/common/components/poster';
import { Strokes } from '@/common/components/strokes';
import { ROUTE } from '@/common/constants/routes';
import { formatDay, formatMoney, plural } from '@/common/helpers/format';
import type { Money } from '@/common/types/services';

const LINE = 'grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-4 py-3.5';
const NAME = 'display block text-[1.375rem] !leading-[1.05] lg:text-[1.625rem]';

/** What each show left behind. On a phone only that, and its date. */
export const ShowMoney = ({
  shows,
}: {
  shows: (Money['shows'][number] & { tickets?: number })[];
}) => {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {shows.map(
        ({
          event,
          tickets,
          currency,
          salesMinor,
          refundedMinor,
          feeMinor,
          gstMinor,
          yoursMinor,
        }) => {
          const taken = feeMinor + gstMinor;
          return (
            <li key={`${event.id}:${currency}`}>
              <Link href={`${ROUTE.EVENTS}/${event.id}`} className={`row-link ${LINE}`}>
                <Poster seed={event.id} className="aspect-[4/5] w-full" />
                <span className="min-w-0">
                  <span className={NAME}>{event.name}</span>
                  <span className="mt-1 block text-mute">
                    {formatDay(event.startsAt, event.timezone)}
                    {tickets !== undefined && `, ${plural(tickets, 'ticket')}`}
                  </span>
                  <span className="figures mt-0.5 block text-mute max-md:hidden">
                    {formatMoney(salesMinor, currency)} sold
                    {refundedMinor > 0 && `, ${formatMoney(refundedMinor, currency)} refunded`}
                    {taken > 0 && `, ${formatMoney(taken, currency)} fee and GST`}
                  </span>
                </span>
                <span className="figures text-right text-lg font-bold lg:text-xl">
                  {formatMoney(yoursMinor, currency)}
                  <span className="block text-[0.9375rem] font-normal text-mute">yours</span>
                </span>
              </Link>
            </li>
          );
        },
      )}
    </ul>
  );
};

const NAMES = ['7em', '4.5em', '6em', '5em'];

export const ShowMoneyBlank = ({ rows }: { rows: number }) => (
  <ul className="divide-y divide-line border-y border-line">
    {Array.from({ length: rows }, (_, row) => (
      <li key={row} className={LINE}>
        <BlankPoster bare className="aspect-[4/5] w-full" />
        <span className="min-w-0">
          <span className={NAME}>
            <Strokes w={NAMES[row % NAMES.length]} />
          </span>
          <span className="mt-1 block text-mute">
            <Strokes w="11ch" />
          </span>
          <span className="mt-0.5 block text-mute max-md:hidden">
            <Strokes w="26ch" />
          </span>
        </span>
        <span className="text-right text-lg font-bold lg:text-xl">
          <Strokes w="6ch" />
          <span className="block text-[0.9375rem] font-normal text-mute">yours</span>
        </span>
      </li>
    ))}
  </ul>
);
