import { memo } from 'react';
import { Poster } from '@/common/components/poster';
import { randomFrom } from '@/common/helpers/poster-seed';
import { QUEUE_SCENE, type QueueScene } from '@/modules/event/constants/waiting-room';
import { STROKES, strokesFor } from '@/modules/event/helpers/line';

/**
 * `crowd`: nobody has a place yet, and the show is behind them. `line`: everyone in order, the show at the far end. `open`:
 * nobody is left in between.
 */
export type Scene = QueueScene;

interface Props {
  seed: string;
  scene: Scene;
  /** People between the buyer and the show. */
  ahead?: number;
  /** The buyer is one of them, in pink. */
  joined?: boolean;
  soldOut?: boolean;
}

interface Place {
  x: number;
  size: number;
}

// The drawing is 600 by 200. Everything in it shrinks towards one point: eye level, on the right edge
const WIDTH = 600;
const EYE_LEVEL = 64;
/** The size of each stroke, compared with the one before it. */
const SHRINK = 0.93;
/** Where the page cannot know how long the line is. */
const LONG = 50_000;
/** The size of the show while the crowd waits for it. */
const BEHIND_CROWD = 0.38;
/** Up to a little before the show. */
const CROWD_WIDTH = WIDTH * (1 - BEHIND_CROWD) - 16;
const MOVES = 'transition-[transform,opacity] duration-[1200ms] ease-in-out';

/** Browsers and Node may differ in the last digit of a power, which would break hydration. */
const round = (value: number) => Math.round(value * 1000) / 1000;

const inLine = (nth: number): Place => {
  const size = SHRINK ** nth;
  return { x: WIDTH * (1 - size), size };
};

/**
 * Everyone somewhere in front of the show, the far ones smaller and closer together. Whoever is near stays near when the line
 * forms, so that nobody crosses the whole picture.
 */
const crowdOf = (seed: string): Place[] => {
  const random = randomFrom(`${seed}:crowd`);
  return Array.from({ length: STROKES }, (_, i) => {
    const far = (i + random() * 0.8) / STROKES;
    return {
      x: CROWD_WIDTH * (1 - (1 - far) ** 1.5),
      size: 0.88 - 0.5 * far + (random() - 0.5) * 0.24,
    };
  }).toSorted((a, b) => b.size - a.size);
};

const moveTo = ({ x, size }: Place) =>
  `translate(${round(x)}px, ${round(EYE_LEVEL * (1 - size))}px) scale(${round(size)})`;

const doorway = (scene: Scene, reach: number): string => {
  switch (scene) {
    case QUEUE_SCENE.CROWD:
      return `scale(${BEHIND_CROWD})`;
    case QUEUE_SCENE.QUEUE:
      return `scale(${round(SHRINK ** (reach + 1))})`;
    case QUEUE_SCENE.OPEN:
      return 'scale(1)';
  }
};

const yourPlace = (scene: Scene, joined: boolean): Place => {
  if (!joined) {
    return { x: -30, size: 1 };
  } // just outside, to walk in from there
  return scene === QUEUE_SCENE.CROWD ? { x: 150, size: 0.92 } : { x: 0, size: 1 };
};

/**
 * The line of strokes as someone standing in it sees it: the people ahead, and the show at the end, which grows as they
 * go in. Only for the eye: what it shows is also written beside it. Redrawn when the line moves, not with every second.
 */
export const LinePicture = memo(
  ({ seed, scene, ahead = LONG, joined = false, soldOut = false }: Props) => {
    const reach = strokesFor(ahead);
    const crowd = crowdOf(seed);
    const you = yourPlace(scene, joined);
    const visible = (nth: number) =>
      scene === QUEUE_SCENE.CROWD || (scene === QUEUE_SCENE.QUEUE && nth <= reach);
    return (
      <div aria-hidden className="mt-5 lg:mt-7">
        <div className="relative aspect-[9/4] lg:aspect-[3/1]">
          <div
            className={`absolute inset-0 origin-[100%_32%] ${MOVES}`}
            style={{ transform: doorway(scene, reach) }}
          >
            <Poster
              seed={seed}
              strip
              className={`size-full ${soldOut ? 'opacity-55 grayscale' : ''}`}
            />
          </div>
          <svg
            viewBox="0 0 600 200"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
          >
            {/* The far ones first, so that the near ones stand in front of them */}
            {crowd.toReversed().map((spot, i) => {
              const nth = STROKES - i;
              const place = scene === QUEUE_SCENE.CROWD ? spot : inLine(nth);
              return (
                <rect
                  key={nth}
                  y="16"
                  width="9"
                  height="184"
                  fill="currentColor"
                  className={MOVES}
                  style={{
                    transform: moveTo(place),
                    opacity: visible(nth) ? round(0.4 + 0.6 * place.size) : 0,
                  }}
                />
              );
            })}
            {/* The dark edge keeps the pink apart from a pink or red poster */}
            <rect
              y="8"
              width="12"
              height="192"
              stroke="var(--color-canvas)"
              strokeWidth="6"
              className={`fill-rani [paint-order:stroke] ${MOVES}`}
              style={{ transform: moveTo(you), opacity: joined ? 1 : 0 }}
            />
          </svg>
        </div>
        {/* As wide as the picture, so that its own per cent are the picture's */}
        <div className="overflow-x-clip">
          <p
            className={`mt-1.5 font-bold text-rani ${MOVES}`}
            style={{
              transform: `translateX(${round((you.x / WIDTH) * 100)}%)`,
              opacity: joined ? 1 : 0,
            }}
          >
            You
          </p>
        </div>
      </div>
    );
  },
);
