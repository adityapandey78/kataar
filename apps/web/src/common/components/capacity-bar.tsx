import type { ReactNode } from 'react';
import { Help } from '@/common/components/controls';
import { PLACE_STATE, type PlaceState } from '@/common/constants/progress';
import { capacityBarStrokes } from '@/common/helpers/capacity-bar';
import { formatCount } from '@/common/helpers/format';
import type { ShowCounts } from '@/common/types/components';

/** Decorative, so its numbers must also be written beside it, as in `CapacityCounts`. */
export const CapacityBar = ({
  show,
  maxStrokes,
  className = 'h-5',
}: {
  show: ShowCounts;
  maxStrokes: number;
  className?: string;
}) => {
  const { sold, held, free } = capacityBarStrokes(show, maxStrokes);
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

export const CapacityCounts = ({
  show,
  soldLastHour,
  hasHelp = false,
}: {
  show: ShowCounts;
  soldLastHour: number;
  /** Once on a page is enough. */
  hasHelp?: boolean;
}) => {
  return (
    <ul className="figures flex flex-wrap gap-x-7 gap-y-1">
      <Count state={PLACE_STATE.FREE}>{`${formatCount(show.available)} free`}</Count>
      <Count state={PLACE_STATE.SOLD}>{`${formatCount(soldLastHour)} in the last hour`}</Count>
      {/* Its place is kept while nobody pays, or the page would jump with every buyer */}
      <Count
        state={PLACE_STATE.HELD}
        isHidden={show.held === 0}
        help={
          hasHelp && (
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
  isHidden = false,
  help,
  children,
}: {
  state: PlaceState;
  isHidden?: boolean;
  help?: ReactNode;
  children: string;
}) => (
  <li className={`flex items-end gap-2.5 font-semibold ${isHidden ? 'invisible' : ''}`}>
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
