import type { CSSProperties, ReactNode } from 'react';
import { DIMMED_GLOW } from '@/common/constants/looks';
import { paletteFor } from '@/common/helpers/poster-seed';

export const EventGlow = ({
  eventId,
  x = '72%',
  isQuiet = false,
  children,
}: {
  eventId?: string;
  x?: string;
  /** Then no message lies over it. */
  isQuiet?: boolean;
  children: ReactNode;
}) => {
  const glow = eventId ? paletteFor(eventId).ground : DIMMED_GLOW;
  return (
    <div
      data-quiet={isQuiet || undefined}
      className="ambient"
      style={{ '--glow': glow, '--glow-x': x } as CSSProperties}
    >
      {children}
    </div>
  );
};
