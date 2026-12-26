import type { CSSProperties } from 'react';
import { Mark } from '@/common/components/logo';

const PEOPLE = 26;
const STEP = 10;
const FRONT = 370;
/** Nobody in a queue is as tall as the next. */
const HEIGHTS = [34, 27, 31, 24, 36, 29, 33, 26];
const SERVERS = [0, 34, 68];
const BARS = [60, 70, 80];

/** People move up toward the K. Our servers, at the end, do not. */
export const QueueDrawing = () => (
  <div aria-hidden className="demo-queue flex items-end gap-4">
    <svg viewBox="0 0 374 88" className="min-w-0 grow">
      {SERVERS.flatMap((x, server) =>
        BARS.map((y, bar) => (
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width="26"
            height="7"
            rx="1.5"
            fill={server === bar ? 'var(--color-alert)' : 'var(--color-mute)'}
          />
        )),
      )}
      {Array.from({ length: PEOPLE }, (_, place) => (
        <line
          key={place}
          x1={FRONT - place * STEP}
          x2={FRONT - place * STEP}
          y1={85 - HEIGHTS[place % HEIGHTS.length]!}
          y2={85}
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          style={{ '--place': place } as CSSProperties}
        />
      ))}
    </svg>
    <Mark className="h-14 shrink-0 sm:h-16" />
  </div>
);
