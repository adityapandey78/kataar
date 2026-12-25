import type { Room } from '@/common/types/helpers';

/** Between the control and its list, and between the list and the edge of the window. */
const GAP = 12;
/** What stays in view above the control: its name. */
const NAME = 48;
/** Four rows to choose from. With fewer a list is a keyhole. */
const LEAST = 176;

/** A list opens under its control, where people look for it. If there is no room the page moves first, and then the list gets shorter. */
export const placeUnder = (
  { top, bottom }: Pick<DOMRect, 'top' | 'bottom'>,
  { need, window, canScroll }: Room,
): { scroll: number; above: boolean; room: number } => {
  const below = window - bottom - GAP;
  const scroll = Math.max(0, Math.min(need - below, canScroll, top - NAME));
  const above = below + scroll < Math.min(need, LEAST);
  return { scroll, above, room: above ? top - NAME : below + scroll };
};
