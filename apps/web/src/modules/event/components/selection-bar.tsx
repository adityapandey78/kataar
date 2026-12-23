import { Button } from '@/common/components/button';
import { formatPrice, plural } from '@/common/helpers/format';
import type { TicketLine } from '@/common/types/event';
import type { EventScreenProps } from '@/modules/event/types';
import { TurnTime } from '@/modules/event/components/turn-time';

type Props = Pick<EventScreenProps, 'selection' | 'busy' | 'onHold' | 'room' | 'now'> & {
  /** Leads to the seats. For someone who has chosen nothing yet and may be looking at another part of the page. */
  onLook?(): void;
};

const CARD = 'rounded-xl bg-lifted p-4 shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_0_0_1px_var(--color-line),0_30px_60px_rgb(0_0_0/.8)] lg:pl-7';
const BUTTON = 'mt-4 w-full lg:mt-0 lg:w-auto';

/** What is chosen, what it costs, the time left in a turn, and the one button that matters. */
export function SelectionBar({ selection, busy, onHold, room, now, onLook }: Props) {
  const { lines, count, totalMinor, currency } = selection;
  const turn = room?.step.name === 'inside' && <TurnTime until={room.step.until} now={now} />;
  if (count === 0 && onLook) {
    return (
      <div className={`${CARD} lg:flex lg:items-center lg:gap-8`}>
        {turn}
        <Button tone="rani" onClick={onLook} className={BUTTON}>
          Choose your place
        </Button>
      </div>
    );
  }
  return (
    <div className={CARD}>
      {turn && <div className="mb-4">{turn}</div>}
      <div className="lg:flex lg:items-center lg:gap-8">
        <div className="flex min-w-0 grow items-end justify-between gap-4 px-1 lg:px-0">
          <div className="min-w-0">
            <p className="font-bold">{count === 0 ? 'No seats chosen' : plural(count, 'ticket')}</p>
            <p className="truncate text-[0.9375rem] text-mute">{count === 0 ? 'Tap a free seat to choose it' : summary(lines)}</p>
          </div>
          {count > 0 && <p className="display figures shrink-0 text-[2rem]">{formatPrice(totalMinor, currency)}</p>}
        </div>
        <Button tone="rani" busy={busy} disabled={count === 0} onClick={onHold} className={BUTTON}>
          {count === 0 ? 'Hold tickets' : `Hold ${plural(count, 'ticket')}`}
        </Button>
      </div>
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
