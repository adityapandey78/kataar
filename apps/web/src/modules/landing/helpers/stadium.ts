import { type PlacedSection, placeSections } from '@/common/helpers/seat-geometry';
import { stadiumBlocks } from '@/common/helpers/stadium';

/** The example ground, placed for drawing. */
export const stadium = (): { seatCount: number; sections: PlacedSection[] } => {
  let seatCount = 0;
  const sections = stadiumBlocks().map(({ tier, block, placement, rows }) => ({
    id: `${tier}-${block}`,
    placement,
    rows: rows.map((row) => {
      const firstIndex = seatCount;
      seatCount += row.seats;
      return { ...row, firstIndex };
    }),
  }));
  return { seatCount, sections: placeSections({ seatCount, stage: null, sections })! };
};
