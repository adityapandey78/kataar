import type { CSSProperties } from 'react';

/** It takes its height from the element it stands in. `width` in `ch` for text and `em` for display type. */
export const BlankText = ({ width = '100%' }: { width?: string }) => (
  <span aria-hidden className="strokes" style={{ '--w': width } as CSSProperties} />
);
