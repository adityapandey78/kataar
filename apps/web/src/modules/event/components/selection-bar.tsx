import { Button } from '@/common/components/button';
import { formatPrice, plural } from '@/common/helpers/format';
import type { TicketLine } from '@/common/types/event';
import type { EventScreenProps } from '@/modules/event/types';

/** What is chosen, what it costs, and the one button that matters. */
export function SelectionBar({ selection, busy, onHold }: Pick<EventScreenProps, 'selection' | 'busy' | 'onHold'>) {
  const { lines, count, totalMinor, currency } = selection;
  return (
    <div className="rounded-xl bg-lifted p-4 shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_0_0_1px_var(--color-line),0_30px_60px_rgb(0_0_0/.8)] lg:flex lg:items-center lg:gap-8 lg:pl-7">
      <div className="flex min-w-0 grow items-end justify-between gap-4 px-1 lg:px-0">
        <div className="min-w-0">
          <p className="font-bold">{count === 0 ? 'No seats chosen' : plural(count, 'ticket')}</p>
          <p className="truncate text-[0.9375rem] text-mute">{count === 0 ? 'Tap a free seat to choose it' : summary(lines)}</p>
        </div>
        {count > 0 && <p className="display figures shrink-0 text-[2rem]">{formatPrice(totalMinor, currency)}</p>}
      </div>
      <Button tone="rani" busy={busy} disabled={count === 0} onClick={onHold} className="mt-4 w-full lg:mt-0 lg:w-auto">
        {count === 0 ? 'Hold tickets' : `Hold ${plural(count, 'ticket')}`}
      </Button>
    </div>
  );
}

/** "C12", but "3-16" when the row is a number too. */
const seatName = ({ row, number }: { row: string; number: number }) => (/\d$/.test(row) ? `${row}-${number}` : `${row}${number}`);

/** "Lower Stand C12, C13 and Floor x 2" */
function summary(lines: TicketLine[]): string {
  const bySection = Map.groupBy(lines, (line) => line.section);
  return [...bySection]
    .map(([section, group]) => {
      const seats = group.flatMap(({ seat }) => (seat ? [seatName(seat)] : []));
      return seats.length > 0 ? `${section} ${seats.join(', ')}` : `${section} x ${group.length}`;
    })
    .join(' and ');
}
