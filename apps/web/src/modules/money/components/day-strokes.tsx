'use client';
import { type CSSProperties, useState } from 'react';
import { Strokes } from '@/common/components/strokes';
import { MOUSE } from '@/common/constants/keyboard';
import { bestOf } from '@/modules/money/helpers/strokes';
import type { Stroke } from '@/modules/money/types/helpers';
import '@/modules/money/money.css';

/** The queue motif as a chart: a stroke per day, as tall as its tickets. One is chosen and named in full above them. */
export const DayStrokes = ({ strokes }: { strokes: Stroke[] }) => {
  const [chosen, choose] = useState(() => bestOf(strokes));
  const most = Math.max(1, ...strokes.map(({ tickets }) => tickets));
  const sentence = strokes[chosen]?.sentence;
  return (
    <div>
      <p className="figures min-h-[3em] text-lg font-semibold sm:min-h-0">{sentence}</p>
      <div className="day-strokes" style={{ '--strokes': strokes.length } as CSSProperties}>
        {strokes.map(({ day, tickets }, i) => (
          <span
            key={day}
            aria-hidden
            data-chosen={i === chosen || undefined}
            data-none={tickets === 0 || undefined}
          >
            <i style={{ height: `${(tickets / most) * 100}%` }} />
          </span>
        ))}
        {/* Over the strokes and unseen: finger, mouse, keyboard and screen reader get what they know */}
        <input
          type="range"
          aria-label="Day"
          aria-valuetext={sentence}
          min={0}
          max={strokes.length - 1}
          value={chosen}
          onChange={(event) => choose(Number(event.target.value))}
          onPointerMove={({ pointerType, currentTarget, clientX }) => {
            if (pointerType !== MOUSE) {
              return;
            }
            const { left, width } = currentTarget.getBoundingClientRect();
            choose(
              Math.max(
                0,
                Math.min(
                  strokes.length - 1,
                  Math.floor(((clientX - left) / width) * strokes.length),
                ),
              ),
            );
          }}
        />
      </div>
    </div>
  );
};

/** A month of days with nothing in them yet. */
export const DayStrokesBlank = () => (
  <div>
    <p className="min-h-[3em] text-lg font-semibold sm:min-h-0">
      <Strokes w="26ch" />
    </p>
    <div className="day-strokes">
      {Array.from({ length: 30 }, (_, day) => (
        <span key={day} data-none>
          <i />
        </span>
      ))}
    </div>
  </div>
);
