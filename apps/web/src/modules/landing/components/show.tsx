'use client';

import { createContext, type CSSProperties, type ReactNode, use, useMemo, useState } from 'react';
import { inkOn, paletteFor } from '@/common/helpers/poster-seed';
import type { Seat, ExampleShow } from '@/modules/landing/types/components';

export const FIRST_SHOW = 'Midnight Qawwali';

const ShowContext = createContext<ExampleShow | null>(null);

export const useShow = (): ExampleShow => {
  const show = use(ShowContext);
  if (!show) {
    throw new Error('useShow needs a ShowProvider above it');
  }
  return show;
};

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
            '--on-ground': inkOn(ink),
            '--glow': ink.ground,
          } as CSSProperties
        }
      >
        {children}
      </div>
    </ShowContext>
  );
};
