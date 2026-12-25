import type { ReactNode } from 'react';
import { POSTER_FACE, type PosterFace } from '@/common/constants/looks';
import { onGround, type Palette } from '@/common/helpers/poster-seed';

type Random = () => number;
interface Art {
  draw(ink: Palette, random: Random): ReactNode;
  /** Top of the 400 x 134 strip that still reads as this poster when there is only room for a strip. */
  strip: number;
  /** Where the event's name is set: the box is in % of the poster's width, on a 100 x 125 sheet. */
  type: {
    face: PosterFace;
    at: string;
    width: number;
    height: number;
    max: number;
    color(ink: Palette): string;
  };
}

// Browsers may differ in the last digit of sin and cos, which would break hydration
const round = (value: number) => Math.round(value * 10) / 10;
const count = (length: number) => Array.from({ length }, (_, i) => i);
const choose = <T,>(random: Random, options: readonly T[]) =>
  options[Math.floor(random() * options.length)]!;

const flower = (cx: number, cy: number, radius: number, petals: number, turn: number): string => {
  const point = (i: number) => {
    const angle = ((i + turn) / petals) * Math.PI * 2;
    return `${round(cx + radius * Math.cos(angle))} ${round(cy + radius * Math.sin(angle))}`;
  };
  const petal = round(radius * Math.sin(Math.PI / petals) * 1.08);
  return `M${point(0)}${count(petals)
    .map((i) => `A${petal} ${petal} 0 0 1 ${point(i + 1)}`)
    .join('')}Z`;
};

/** A cusped arch, as on a Rajasthani window. */
const arch = (halfWidth: number, spring: number, rise: number): string => {
  const lobes = 9;
  const point = (i: number) => {
    const angle = Math.PI * (1 - i / lobes);
    return [
      round(200 + halfWidth * Math.cos(angle)),
      round(spring - rise * Math.sin(angle)),
    ] as const;
  };
  const bulge = round(halfWidth * 0.19);
  const curve = count(lobes).map((i) => {
    const [x, y] = point(i + 1);
    if (i !== (lobes - 1) / 2) {
      return `A${bulge} ${bulge} 0 0 1 ${x} ${y}`;
    }
    const [fromX, fromY] = point(i);
    return `Q${round(fromX + 8)} ${round(fromY - 24)} 200 ${round(fromY - 40)}Q${round(x - 8)} ${round(y - 24)} ${x} ${y}`;
  });
  return `M${200 - halfWidth} 520V${spring}${curve.join('')}V520Z`;
};

const sun: Art = {
  draw(ink, random) {
    const cx = 130 + random() * 140;
    return (
      <>
        <rect width="400" height="500" fill={ink.ground} />
        <circle cx={round(cx)} cy="372" r="190" fill={ink.a} />
        <circle cx={round(cx + 14)} cy="372" r="118" fill={ink.b} />
        {count(9).map((i) => (
          <rect
            key={i}
            y={round(344 + i * 21)}
            width="400"
            height={round(2 + i * 2.1)}
            fill={ink.ground}
          />
        ))}
        <circle cx={cx > 200 ? 52 : 348} cy="262" r="16" fill={ink.paper} />
      </>
    );
  },
  strip: 205,
  type: {
    face: POSTER_FACE.SLAB,
    at: 'inset-x-[7%] top-[6%]',
    width: 86,
    height: 42,
    max: 27,
    color: onGround,
  },
};

const genda: Art = {
  draw(ink, random) {
    const cx = random() > 0.5 ? 300 : 100;
    const turn = random();
    const fills = [ink.a, ink.b, ink.ground, ink.a, ink.paper, ink.a, ink.b];
    return (
      <>
        <rect width="400" height="500" fill={ink.paper} />
        {fills.map((fill, i) => (
          <path key={i} d={flower(cx, 408, 262 - i * 38, 26 - i * 3, turn + i * 0.5)} fill={fill} />
        ))}
      </>
    );
  },
  strip: 250,
  type: {
    face: POSTER_FACE.FAT,
    at: 'inset-x-[7%] top-[6%]',
    width: 86,
    height: 24,
    max: 21,
    color: (ink) => ink.dark,
  },
};

const jharokha: Art = {
  draw(ink, random) {
    const moon = 160 + random() * 80;
    const layers = [ink.a, ink.paper, ink.b, ink.dark];
    return (
      <>
        <rect width="400" height="500" fill={ink.ground} />
        {count(6).map((row) =>
          count(9).map((column) => (
            <circle
              key={`${row}-${column}`}
              cx={column * 50}
              cy={row * 34 + 8}
              r="4"
              fill={ink.a}
            />
          )),
        )}
        {layers.map((fill, i) => (
          <path key={fill} d={arch(192 - i * 17, 210 + i * 6, 152 - i * 15)} fill={fill} />
        ))}
        <circle cx={round(moon)} cy="176" r="24" fill={ink.paper} />
        <circle cx={round(moon + 10)} cy="170" r="21" fill={ink.dark} />
      </>
    );
  },
  strip: 12,
  type: {
    face: POSTER_FACE.FAT,
    at: 'inset-x-[17%] top-[43%] h-[46%] flex flex-col justify-center text-center',
    width: 66,
    height: 54,
    max: 18,
    color: (ink) => ink.paper,
  },
};

const kolam: Art = {
  draw(ink, random) {
    const size = 40;
    const flips = count(35).map(() => random() > 0.5);
    const scale = choose(random, [1, 1.6]);
    return (
      <>
        <rect width="400" height="500" fill={ink.ground} />
        <g transform={`translate(${200 - 200 * scale} ${160 - 160 * scale}) scale(${scale})`}>
          <g fill="none" stroke={ink.paper} strokeWidth="7">
            {count(8).map((row) =>
              count(10).map((column) => {
                // Mirrored both ways, as a kolam is drawn
                const quarter = Math.min(row, 7 - row) * 5 + Math.min(column, 9 - column);
                const flip = flips[quarter]! !== (row > 3 !== column > 4);
                const x = column * size;
                const y = row * size;
                const d = flip
                  ? `M${x + 20} ${y}A20 20 0 0 1 ${x} ${y + 20}M${x + 40} ${y + 20}A20 20 0 0 0 ${x + 20} ${y + 40}`
                  : `M${x + 20} ${y}A20 20 0 0 0 ${x + 40} ${y + 20}M${x} ${y + 20}A20 20 0 0 1 ${x + 20} ${y + 40}`;
                return <path key={`${row}-${column}`} d={d} />;
              }),
            )}
          </g>
          {count(9).map((row) =>
            count(11).map((column) => (
              <circle
                key={`${row}-${column}`}
                cx={column * size}
                cy={row * size}
                r="6"
                fill={(row + column) % 2 ? ink.a : ink.dark}
              />
            )),
          )}
        </g>
        <rect y="320" width="400" height="180" fill={ink.dark} />
        <rect y="320" width="400" height="9" fill={ink.a} />
      </>
    );
  },
  strip: 60,
  type: {
    face: POSTER_FACE.SLAB,
    at: 'inset-x-[7%] bottom-[5%] h-[27%] flex flex-col justify-center',
    width: 86,
    height: 27,
    max: 20,
    color: (ink) => ink.paper,
  },
};

const beams: Art = {
  draw(ink, random) {
    const lamps = [70, 200, 330].map((x) => ({ x, to: x + (random() - 0.5) * 260 }));
    return (
      <>
        <rect width="400" height="500" fill={ink.dark} />
        {lamps.map(({ x, to }) => (
          <path
            key={x}
            d={`M${x - 7} 0H${x + 7}L${round(to + 105)} 500H${round(to - 105)}Z`}
            fill={ink.ground}
            opacity="0.5"
          />
        ))}
        {count(3).map((row) => (
          <g key={row} fill={[ink.b, ink.a, ink.ground][row]}>
            {count(9).map((i) => {
              const x = i * 52 - 12 + (row % 2) * 26 + random() * 10;
              const y = 392 + row * 38 - random() * 16;
              return (
                <path
                  key={i}
                  d={`M${round(x - 34)} 520V${round(y + 52)}Q${round(x - 32)} ${round(y + 22)} ${round(x)} ${round(y + 22)}T${round(x + 34)} ${round(y + 52)}V520ZM${round(x - 17)} ${round(y)}a17 19 0 1 0 34 0a17 19 0 1 0 -34 0`}
                />
              );
            })}
          </g>
        ))}
      </>
    );
  },
  strip: 362,
  type: {
    face: POSTER_FACE.SLAB,
    at: 'inset-x-[7%] top-[7%]',
    width: 86,
    height: 76,
    max: 30,
    color: (ink) => ink.paper,
  },
};

const cuts: Art = {
  draw(ink, random) {
    const fills = [ink.ground, ink.a, ink.b, ink.dark];
    return (
      <>
        <rect width="400" height="500" fill={ink.paper} />
        {count(12).map((i) => {
          const back = choose(random, fills);
          const front = choose(
            random,
            [...fills, ink.paper].filter((fill) => fill !== back),
          );
          const turn = Math.floor(random() * 4) * 90;
          const shape = choose(random, [
            'M0 0H100A100 100 0 0 1 0 100Z',
            'M0 0A50 50 0 0 0 100 0ZM0 50A50 50 0 0 0 100 50Z',
            'M50 0A50 50 0 0 1 50 100A50 50 0 0 1 50 0Z',
            'M0 0H100L0 100Z',
            'M0 0H25V100H0ZM50 0H75V100H50Z',
          ]);
          return (
            <g key={i} transform={`translate(${(i % 4) * 100} ${200 + Math.floor(i / 4) * 100})`}>
              <rect width="100.5" height="100.5" fill={back} />
              <path d={shape} fill={front} transform={`rotate(${turn} 50 50)`} />
            </g>
          );
        })}
      </>
    );
  },
  strip: 220,
  type: {
    face: POSTER_FACE.SLAB,
    at: 'inset-x-[7%] top-[5%]',
    width: 86,
    height: 41,
    max: 24,
    color: (ink) => ink.dark,
  },
};

const tabla: Art = {
  draw(ink, random) {
    const driftX = (random() - 0.5) * 60;
    const fills = [ink.a, ink.ground, ink.paper, ink.ground, ink.b, ink.ground];
    return (
      <>
        <rect width="400" height="500" fill={ink.ground} />
        {count(15).map((i) => (
          <circle
            key={i}
            cx={round(200 + driftX * (1 - i / 14))}
            cy={round(420 - i * 12.2)}
            r={round(440 - i * 21)}
            fill={fills[i % 6]}
          />
        ))}
        <circle cx="200" cy="249" r="138" fill={ink.dark} />
      </>
    );
  },
  strip: 340,
  type: {
    face: POSTER_FACE.FAT,
    at: 'inset-x-[20%] top-[27%] h-[46%] flex flex-col justify-center text-center',
    width: 60,
    height: 40,
    max: 17,
    color: (ink) => ink.paper,
  },
};

export const ART: Art[] = [sun, genda, jharokha, kolam, beams, cuts, tabla];
