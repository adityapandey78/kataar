import type { CSSProperties } from 'react';

/**
 * Words that are not here yet, as a quiet bar on the line they will stand on. It stands inside the element the words will stand in, and
 * takes its height from there. `w` in `ch` for text and `em` for display type.
 */
export const Strokes = ({ w = '100%' }: { w?: string }) => (
  <span aria-hidden className="strokes" style={{ '--w': w } as CSSProperties} />
);
