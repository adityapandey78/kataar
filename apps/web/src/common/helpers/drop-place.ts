import type { ListSpace } from '@/common/types/helpers';

const GAP = 12;
/** The control's name stays in view above it. */
const LABEL_HEIGHT = 48;
/** Four rows. With fewer a list is a keyhole. */
const MIN_LIST_HEIGHT = 176;

export const placeUnder = (
  { top, bottom }: Pick<DOMRect, 'top' | 'bottom'>,
  { neededHeight, windowHeight, scrollableHeight }: ListSpace,
): { scrollBy: number; isAbove: boolean; room: number } => {
  const roomBelow = windowHeight - bottom - GAP;
  const roomAbove = top - LABEL_HEIGHT;
  const scrollBy = Math.max(0, Math.min(neededHeight - roomBelow, scrollableHeight, roomAbove));
  const roomAfterScroll = roomBelow + scrollBy;
  const isAbove = roomAfterScroll < Math.min(neededHeight, MIN_LIST_HEIGHT);
  return { scrollBy, isAbove, room: isAbove ? roomAbove : roomAfterScroll };
};
