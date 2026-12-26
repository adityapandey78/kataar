import { memo } from 'react';
import { Poster } from '@/common/components/poster';
import { randomFrom } from '@/common/helpers/poster-seed';
import { QUEUE_SCENE, type QueueScene } from '@/modules/event/constants/waiting-room';
import { MAX_STROKES, countStrokes } from '@/modules/event/helpers/queue-strokes';
import type { QueuePictureProps, StrokePosition } from '@/modules/event/types/components';

const WIDTH = 600;
const EYE_LEVEL = 64;
const NEXT_STROKE_RATIO = 0.93;
const ASSUMED_AHEAD = 50_000;
const SHOW_SCALE_BEHIND_CROWD = 0.38;
const CROWD_WIDTH = WIDTH * (1 - SHOW_SCALE_BEHIND_CROWD) - 16;
const TRANSITION = 'transition-[transform,opacity] duration-[1200ms] ease-in-out';

/** Browsers and Node may differ in the last digit of a power, which would break hydration. */
const round = (value: number) => Math.round(value * 1000) / 1000;

const positionInQueue = (nth: number): StrokePosition => {
  const size = NEXT_STROKE_RATIO ** nth;
  return { x: WIDTH * (1 - size), size };
};

/**
 * Everyone somewhere in front of the show, the far ones smaller and closer together. Whoever is near stays near when the queue
 * forms, so that nobody crosses the whole picture.
 */
const crowdPositions = (seed: string): StrokePosition[] => {
  const random = randomFrom(`${seed}:crowd`);
  return Array.from({ length: MAX_STROKES }, (_, i) => {
    const distance = (i + random() * 0.8) / MAX_STROKES;
    return {
      x: CROWD_WIDTH * (1 - (1 - distance) ** 1.5),
      size: 0.88 - 0.5 * distance + (random() - 0.5) * 0.24,
    };
  }).toSorted((a, b) => b.size - a.size);
};

const toTransform = ({ x, size }: StrokePosition) =>
  `translate(${round(x)}px, ${round(EYE_LEVEL * (1 - size))}px) scale(${round(size)})`;

const showTransform = (scene: QueueScene, strokeCount: number): string => {
  switch (scene) {
    case QUEUE_SCENE.CROWD:
      return `scale(${SHOW_SCALE_BEHIND_CROWD})`;
    case QUEUE_SCENE.QUEUE:
      return `scale(${round(NEXT_STROKE_RATIO ** (strokeCount + 1))})`;
    case QUEUE_SCENE.OPEN:
      return 'scale(1)';
  }
};

const buyerPosition = (scene: QueueScene, hasJoined: boolean): StrokePosition => {
  if (!hasJoined) {
    return { x: -30, size: 1 };
  }
  return scene === QUEUE_SCENE.CROWD ? { x: 150, size: 0.92 } : { x: 0, size: 1 };
};

/** Only for the eye: what it shows is also written beside it. Redrawn when the queue moves, not with every second. */
export const QueuePicture = memo(
  ({
    seed,
    scene,
    ahead = ASSUMED_AHEAD,
    hasJoined = false,
    isSoldOut = false,
  }: QueuePictureProps) => {
    const strokeCount = countStrokes(ahead);
    const crowd = crowdPositions(seed);
    const buyer = buyerPosition(scene, hasJoined);
    const isVisible = (nth: number) =>
      scene === QUEUE_SCENE.CROWD || (scene === QUEUE_SCENE.QUEUE && nth <= strokeCount);
    return (
      <div aria-hidden className="mt-5 lg:mt-7">
        <div className="relative aspect-[9/4] lg:aspect-[3/1]">
          <div
            className={`absolute inset-0 origin-[100%_32%] ${TRANSITION}`}
            style={{ transform: showTransform(scene, strokeCount) }}
          >
            <Poster
              seed={seed}
              strip
              className={`size-full ${isSoldOut ? 'opacity-55 grayscale' : ''}`}
            />
          </div>
          <svg
            viewBox="0 0 600 200"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
          >
            {/* The far ones first, so that the near ones stand in front of them */}
            {crowd.toReversed().map((positionInCrowd, i) => {
              const nth = MAX_STROKES - i;
              const position = scene === QUEUE_SCENE.CROWD ? positionInCrowd : positionInQueue(nth);
              return (
                <rect
                  key={nth}
                  y="16"
                  width="9"
                  height="184"
                  fill="currentColor"
                  className={TRANSITION}
                  style={{
                    transform: toTransform(position),
                    opacity: isVisible(nth) ? round(0.4 + 0.6 * position.size) : 0,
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
              className={`fill-rani [paint-order:stroke] ${TRANSITION}`}
              style={{ transform: toTransform(buyer), opacity: hasJoined ? 1 : 0 }}
            />
          </svg>
        </div>
        {/* As wide as the picture, so that its own per cent are the picture's */}
        <div className="overflow-x-clip">
          <p
            className={`mt-1.5 font-bold text-rani ${TRANSITION}`}
            style={{
              transform: `translateX(${round((buyer.x / WIDTH) * 100)}%)`,
              opacity: hasJoined ? 1 : 0,
            }}
          >
            You
          </p>
        </div>
      </div>
    );
  },
);
