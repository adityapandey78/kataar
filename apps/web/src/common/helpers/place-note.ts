/** Kept free at the edge of the screen. */
const EDGE = 8;
/** Between a note and what it is about. The arrow stands in it, 7px high. */
const GAP = 9;
/** Half an arrow and the round corner: nearer to the end of the note there is nothing to stand on. */
const CORNER = 13;

/** Puts an open note above a thing, or below it when there is no room. Its arrow stays at the thing's middle when the edge of the screen pushes the note aside. */
export const placeNote = (note: HTMLElement, thing: Element): void => {
  const at = thing.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = note;
  const middle = at.left + at.width / 2;
  const left = Math.max(
    EDGE,
    Math.min(middle - width / 2, document.documentElement.clientWidth - width - EDGE),
  );
  const below = at.top - height - GAP < EDGE;
  note.dataset.side = below ? 'below' : 'above';
  note.style.left = `${left}px`;
  note.style.top = `${below ? at.bottom + GAP : at.top - height - GAP}px`;
  note.style.setProperty(
    '--arrow',
    `${Math.max(CORNER, Math.min(middle - left, width - CORNER))}px`,
  );
};
