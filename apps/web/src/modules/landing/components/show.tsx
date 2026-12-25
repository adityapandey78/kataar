'use client';

import { createContext, type CSSProperties, type ReactNode, use, useMemo, useState } from 'react';
import { onGround, paletteFor } from '@/common/helpers/poster-seed';

export const FIRST_SHOW = 'Midnight Qawwali';

export interface Seat {
  section: string;
  row: string;
  number: number;
}
interface Show {
  /** As shown: what the visitor typed, or an example. */
  name: string;
  /** What the poster is drawn from. */
  seed: string;
  seat: Seat;
  setName(name: string): void;
  setSeed(seed: string): void;
  setSeat(seat: Seat): void;
}

const ShowContext = createContext<Show | null>(null);

export const useShow = (): Show => {
  const show = use(ShowContext);
  if (!show) {
    throw new Error('useShow needs a ShowProvider above it');
  }
  return show;
};

/** The show a visitor names at the top of the page is the one they buy a ticket for further down. */
export const ShowProvider = ({ children }: { children: ReactNode }) => {
  const [name, setName] = useState(FIRST_SHOW);
  const [seed, setSeed] = useState(FIRST_SHOW);
  const [seat, setSeat] = useState<Seat>({ section: 'Stalls', row: 'C', number: 7 });
  const show = useMemo(() => ({ name, seed, seat, setName, setSeed, setSeat }), [name, seed, seat]);
  const ink = paletteFor(seed);
  return (
    <ShowContext value={show}>
      <div
        className="overflow-x-clip"
        style={
          {
            '--ground': ink.ground,
            '--on-ground': onGround(ink),
            '--glow': ink.ground,
          } as CSSProperties
        }
      >
        {children}
      </div>
    </ShowContext>
  );
};
