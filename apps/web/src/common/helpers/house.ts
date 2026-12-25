import { PLACE_STATE } from '@/common/constants/progress';
interface Places {
  capacity: number;
  sold: number;
  held: number;
}

export interface Strokes {
  sold: number;
  held: number;
  free: number;
}

/**
 * A house drawn as at most `most` strokes: one per place while they fit, in proportion after that. A single ticket in
 * a stadium still gets a stroke, and a single free place keeps one, so the line never says "none" or "full" too early.
 */
export const houseStrokes = ({ capacity, sold, held }: Places, most: number): Strokes => {
  if (capacity <= most) {
    return { sold, held, free: Math.max(0, capacity - sold - held) };
  }
  const share = (places: number) =>
    places > 0 ? Math.max(1, Math.round((places / capacity) * most)) : 0;
  const pink = share(held);
  const kept = capacity - sold - held > 0 ? 1 : 0;
  const tall = Math.min(share(sold), most - pink - kept);
  return {
    [PLACE_STATE.SOLD]: tall,
    [PLACE_STATE.HELD]: pink,
    [PLACE_STATE.FREE]: most - tall - pink,
  };
};
