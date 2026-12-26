import type { CSSProperties, ReactNode } from 'react';
import { POSTER_ART } from '@/common/components/poster-art';
import { PosterPicture } from '@/common/components/poster-picture';
import {
  fitType,
  INK_STRIP,
  paletteFor,
  pickBySeed,
  randomFrom,
} from '@/common/helpers/poster-seed';
import type { PosterProps } from '@/common/types/components';

const FACES = {
  fat: { className: 'font-display tracking-[-0.03em]', glyph: 0.56, leading: 0.94 },
  slab: {
    className: 'font-extrabold uppercase font-stretch-condensed tracking-[-0.025em]',
    glyph: 0.49,
    leading: 0.82,
  },
};

/** The same event always gets the same poster. */
export const Poster = ({ seed, name, picture, strip = false, className = '' }: PosterProps) => {
  const art = POSTER_ART[pickBySeed(seed, POSTER_ART.length)]!;
  const palette = paletteFor(seed);
  const face = FACES[art.type.face];
  const printedName = name && (
    <div className={`absolute ${art.type.at}`} style={{ color: art.type.color(palette) }}>
      <span
        className={`block text-balance ${face.className}`}
        style={{
          fontSize: `${fitType(name, { ...art.type, ...face })}cqw`,
          lineHeight: face.leading,
        }}
      >
        {name}
      </span>
    </div>
  );
  return (
    <div aria-hidden className={`poster grain ${className}`}>
      <svg
        viewBox={strip ? `0 ${art.strip} 400 134` : '0 0 400 500'}
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 size-full"
      >
        {art.draw(palette, randomFrom(seed))}
      </svg>
      {picture ? (
        <PosterPicture key={picture.id} picture={picture} fallback={printedName} onBand={strip} />
      ) : (
        printedName
      )}
    </div>
  );
};

export const PosterPile = ({
  seed,
  more,
  className = '',
  children,
}: {
  seed: string;
  more: number;
  className?: string;
  children: ReactNode;
}) => {
  const { a, b } = paletteFor(seed);
  return (
    <div className={`poster-pile ${className}`}>
      {[a, b].slice(0, more).map((ink) => (
        <i key={ink} aria-hidden style={{ background: ink }} />
      ))}
      {children}
    </div>
  );
};

const inkStops = INK_STRIP.map(
  (ink, place) => `${ink} 0 ${((place + 1) / INK_STRIP.length) * 100}%`,
);
const INK_GRADIENT = `linear-gradient(90deg, ${inkStops.join(', ')})`;

export const BlankPoster = ({
  bare = false,
  className = '',
}: {
  bare?: boolean;
  className?: string;
}) => (
  <div
    aria-hidden
    className={`poster unprinted ${className}`}
    data-bare={bare || undefined}
    style={{ '--strip': INK_GRADIENT } as CSSProperties}
  />
);
