import { KEYBOARD_KEY } from '@/common/constants/keyboard';
import type { SeatMapRow } from '@/common/types/event';
import type { OpenSection } from '@/modules/event/types/event';

const ROWS_PER_PAGE = 10;

/** The seat a key press leads to, or null when the key is not ours. Rows are centred, so up and down keep the column seen on screen. */
export const findNextSeat = (
  rows: SeatMapRow[],
  activeSeat: number,
  key: string,
): number | null => {
  const rowIndex = rows.findIndex(
    (row) => activeSeat >= row.firstIndex && activeSeat < row.firstIndex + row.seats,
  );
  const row = rows[rowIndex];
  if (!row) {
    return null;
  }
  const lastSeat = row.firstIndex + row.seats - 1;

  const moveRows = (step: number) => {
    const target = rows[Math.min(rows.length - 1, Math.max(0, rowIndex + step))]!;
    const column = activeSeat - row.firstIndex + Math.floor((target.seats - row.seats) / 2);
    return target.firstIndex + Math.min(target.seats - 1, Math.max(0, column));
  };

  switch (key) {
    case KEYBOARD_KEY.ARROW_LEFT:
      return Math.max(row.firstIndex, activeSeat - 1);
    case KEYBOARD_KEY.ARROW_RIGHT:
      return Math.min(lastSeat, activeSeat + 1);
    case KEYBOARD_KEY.ARROW_UP:
      return moveRows(-1);
    case KEYBOARD_KEY.ARROW_DOWN:
      return moveRows(1);
    case KEYBOARD_KEY.PAGE_UP:
      return moveRows(-ROWS_PER_PAGE);
    case KEYBOARD_KEY.PAGE_DOWN:
      return moveRows(ROWS_PER_PAGE);
    case KEYBOARD_KEY.HOME:
      return row.firstIndex;
    case KEYBOARD_KEY.END:
      return lastSeat;
    default:
      return null;
  }
};

/** The next seat after `from` that can be had, from the first one again after the last. Undefined when there is none. */
export const findFreeSeat = (
  rows: SeatMapRow[],
  from: number,
  { isFree, isSelected }: Pick<OpenSection, 'isFree' | 'isSelected'>,
): number | undefined => {
  const freeSeats = rows
    .flatMap(({ firstIndex, seats }) =>
      Array.from({ length: seats }, (_, offset) => firstIndex + offset),
    )
    .filter((index) => isFree(index) && !isSelected(index));
  return freeSeats.find((index) => index > from) ?? freeSeats[0];
};
