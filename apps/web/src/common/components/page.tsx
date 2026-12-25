import type { CSSProperties, ReactNode } from 'react';
import { paletteFor } from '@/common/helpers/poster-seed';

/** The measure of every organizer page. With a show, its poster's light falls on the page, as it does in the store. */
export const Page = ({ showId, children }: { showId?: string; children: ReactNode }) => {
  const inside = (
    <div className="mx-auto w-full max-w-[84rem] px-5 pt-8 pb-20 lg:px-10 lg:pt-12">{children}</div>
  );
  if (!showId) {
    return inside;
  }
  return (
    <div
      className="ambient"
      style={{ '--glow': paletteFor(showId).ground, '--glow-x': '72%' } as CSSProperties}
    >
      {inside}
    </div>
  );
};
