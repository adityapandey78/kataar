import { PLACE_STATE } from '@/common/constants/progress';
import type { Places, StrokeCounts } from '@/common/types/helpers';

/** A single ticket or free place still gets a stroke, so the bar never says "none" or "full" too early. */
export const capacityBarStrokes = (
  { capacity, sold, held }: Places,
  maxStrokes: number,
): StrokeCounts => {
  const free = capacity - sold - held;
  if (capacity <= maxStrokes) {
    return { sold, held, free: Math.max(0, free) };
  }
  const toStrokes = (places: number) =>
    places > 0 ? Math.max(1, Math.round((places / capacity) * maxStrokes)) : 0;
  const heldStrokes = toStrokes(held);
  const minFreeStrokes = free > 0 ? 1 : 0;
  const soldStrokes = Math.min(toStrokes(sold), maxStrokes - heldStrokes - minFreeStrokes);
  return {
    [PLACE_STATE.SOLD]: soldStrokes,
    [PLACE_STATE.HELD]: heldStrokes,
    [PLACE_STATE.FREE]: maxStrokes - soldStrokes - heldStrokes,
  };
};
