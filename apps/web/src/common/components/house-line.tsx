import type { ReactNode } from 'react';
import { Help } from '@/common/components/controls';
import { PLACE_STATE, type PlaceState } from '@/common/constants/progress';
import { formatCount } from '@/common/helpers/format';
import { houseStrokes } from '@/common/helpers/house';
import type { Show } from '@/common/services/sales';

type Counted = Pick<Show, 'capacity' | 'sold' | 'held' | 'available'>;

/**
 * The queue motif as the one chart organizers read: a stroke per place, tall when sold, pink and half way up while
 * someone pays, short when free. Decorative, so its numbers must also be written beside it.
 */
export const HouseLine = ({
  show,
  most,
  className = 'h-5',
}: {
  show: Counted;
  most: number;
  className?: string;
}) => {
  const { sold, held, free } = houseStrokes(show, most);
  const total = sold + held + free;
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${total * 6 - 3} 20`}
      preserveAspectRatio="none"
      className={`house-line w-full ${className}`}
    >
      {Array.from({ length: total }, (_, place) => (
        <rect
          key={place}
          x={place * 6}
          width="3"
          height="20"
          data-state={strokeState(place, sold, held)}
        />
      ))}
    </svg>
  );
};

const strokeState = (place: number, sold: number, held: number): PlaceState => {
  if (place < sold) {
    return PLACE_STATE.SOLD;
  }
  return place < sold + held ? PLACE_STATE.HELD : PLACE_STATE.FREE;
};

/** The line's numbers. Each stands next to the stroke it counts, so the text is also the key to the drawing. */
export const HouseCounts = ({
  show,
  soldLastHour,
  explained = false,
}: {
  show: Counted;
  soldLastHour: number;
  /** Once on a page is enough. */ explained?: boolean;
}) => {
  return (
    <ul className="figures flex flex-wrap gap-x-7 gap-y-1">
      <Count state={PLACE_STATE.FREE}>{`${formatCount(show.available)} free`}</Count>
      <Count state={PLACE_STATE.SOLD}>{`${formatCount(soldLastHour)} in the last hour`}</Count>
      {/* Its place is kept while nobody pays, or the page would jump with every buyer */}
      <Count
        state={PLACE_STATE.HELD}
        unseen={show.held === 0}
        help={
          explained && (
            <Help about="being paid for">
              Somebody has picked these places and has a few minutes to pay. If they do not, the
              places go back on sale.
            </Help>
          )
        }
      >
        {`${formatCount(show.held)} being paid for`}
      </Count>
    </ul>
  );
};

const Count = ({
  state,
  unseen = false,
  help,
  children,
}: {
  state: PlaceState;
  unseen?: boolean;
  help?: ReactNode;
  children: string;
}) => (
  <li className={`flex items-end gap-2.5 font-semibold ${unseen ? 'invisible' : ''}`}>
    <svg
      aria-hidden
      viewBox="0 0 3 20"
      className="house-line house-key mb-[0.28em] h-[0.95em] w-[0.24em]"
      preserveAspectRatio="none"
    >
      <rect width="3" height="20" data-state={state} />
    </svg>
    <span>{children}</span>
    {help}
  </li>
);
