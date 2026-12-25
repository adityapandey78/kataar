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
    case 'ArrowLeft':
      return Math.max(row.firstIndex, active - 1);
    case 'ArrowRight':
      return Math.min(last, active + 1);
    case 'ArrowUp':
      return toRow(-1);
    case 'ArrowDown':
      return toRow(1);
    case 'PageUp':
      return toRow(-PAGE);
    case 'PageDown':
      return toRow(PAGE);
    case 'Home':
      return row.firstIndex;
    case 'End':
      return last;
    default:
      return null;
  }
};
