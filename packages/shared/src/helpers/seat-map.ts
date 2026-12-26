import type { SeatMap, SeatMapRow } from '../contracts/seat-map.ts';

export const findSeat = (
  { sections }: Pick<SeatMap, 'sections'>,
  index: number,
): { sectionId: string; row: string; number: number } | null => {
  for (const section of sections) {
    const row = section.rows.find((candidate) => rowContains(candidate, index));
    if (row) {
      return { sectionId: section.id, row: row.label, number: index - row.firstIndex + 1 };
    }
  }
  return null;
};

const rowContains = (row: SeatMapRow, index: number) =>
  index >= row.firstIndex && index < row.firstIndex + row.seats;
