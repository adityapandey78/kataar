import { clamp } from '@/common/helpers/clamp';

const SCREEN_MARGIN = 8;
/** Between a note and what it is about. The arrow stands in it, 7px high. */
const GAP = 9;
/** Half an arrow and the round corner: nearer to the end of the note there is nothing to stand on. */
const MIN_ARROW_OFFSET = 13;

export const placeNote = (note: HTMLElement, element: Element): void => {
  const box = element.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = note;
  const middle = box.left + box.width / 2;
  const maxLeft = document.documentElement.clientWidth - width - SCREEN_MARGIN;
  const left = clamp(middle - width / 2, SCREEN_MARGIN, maxLeft);
  const topAbove = box.top - height - GAP;
  const isBelow = topAbove < SCREEN_MARGIN;
  note.dataset.side = isBelow ? 'below' : 'above';
  note.style.left = `${left}px`;
  note.style.top = `${isBelow ? box.bottom + GAP : topAbove}px`;
  const arrowOffset = clamp(middle - left, MIN_ARROW_OFFSET, width - MIN_ARROW_OFFSET);
  note.style.setProperty('--arrow', `${arrowOffset}px`);
};
