import { KEYBOARD_KEY } from '@/common/constants/keyboard';
import type { SeatMapRow } from '@/common/types/event';

const PAGE = 10;

/** The seat a key press leads to, or null when the key is not ours. Rows are centred, so up and down keep the column seen on screen. */
export const move = (rows: SeatMapRow[], active: number, key: string): number | null => {
  const at = rows.findIndex(
    (row) => active >= row.firstIndex && active < row.firstIndex + row.seats,
  );
  const row = rows[at];
  if (!row) {
    return null;
  }
  const last = row.firstIndex + row.seats - 1;

  const toRow = (step: number) => {
    const target = rows[Math.min(rows.length - 1, Math.max(0, at + step))]!;
    const column = active - row.firstIndex + Math.floor((target.seats - row.seats) / 2);
    return target.firstIndex + Math.min(target.seats - 1, Math.max(0, column));
  };

  switch (key) {
    case KEYBOARD_KEY.ARROW_LEFT:
      return Math.max(row.firstIndex, active - 1);
    case KEYBOARD_KEY.ARROW_RIGHT:
      return Math.min(last, active + 1);
    case KEYBOARD_KEY.ARROW_UP:
      return toRow(-1);
    case KEYBOARD_KEY.ARROW_DOWN:
      return toRow(1);
    case KEYBOARD_KEY.PAGE_UP:
      return toRow(-PAGE);
    case KEYBOARD_KEY.PAGE_DOWN:
      return toRow(PAGE);
    case KEYBOARD_KEY.HOME:
      return row.firstIndex;
    case KEYBOARD_KEY.END:
      return last;
    default:
      return null;
  }
};
