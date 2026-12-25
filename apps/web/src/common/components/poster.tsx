import type { CSSProperties, ReactNode } from 'react';
import type { Picture } from '@kataar/shared';
import { ART } from '@/common/components/poster-art';
import { PosterPicture } from '@/common/components/poster-picture';
import { fitType, INK_STRIP, paletteFor, pick, randomFrom } from '@/common/helpers/poster-seed';

const FACES = {
  fat: { className: 'font-display tracking-[-0.03em]', glyph: 0.56, leading: 0.94 },
  slab: {
    className: 'font-extrabold uppercase font-stretch-condensed tracking-[-0.025em]',
    glyph: 0.49,
    leading: 0.82,
  },
};

interface Props {
  seed: string;
  /** Leave out for art alone. */
  name?: string;
  /** The organizer's own. It lies on the artwork, and then nothing is printed on that. */
  picture?: Picture | null;
  /** Show only the strip of the poster worth showing in a small or wide space. */
  strip?: boolean;
  className?: string;
}

/** Artwork printed from the event's id: the same event always gets the same poster. */
export const Poster = ({ seed, name, picture, strip = false, className = '' }: Props) => {
  const art = ART[pick(seed, ART.length)]!;
  const ink = paletteFor(seed);
  const face = FACES[art.type.face];
  const printed = name && (
    <div className={`absolute ${art.type.at}`} style={{ color: art.type.color(ink) }}>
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
        {art.draw(ink, randomFrom(seed))}
      </svg>
      {picture ? (
        <PosterPicture key={picture.id} picture={picture} instead={printed} onBand={strip} />
      ) : (
        printed
      )}
    </div>
  );
};

/** A series is a pile of sheets: up to two more look out behind the one on top, in its own inks. */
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

const STRIP = `linear-gradient(90deg, ${INK_STRIP.map((ink, i) => `${ink} 0 ${((i + 1) / INK_STRIP.length) * 100}%`).join(', ')})`;

/** The sheet before anything is printed on it: crop marks and the inks to come. `bare` where it is too small for them. */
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
    style={{ '--strip': STRIP } as CSSProperties}
  />
);
