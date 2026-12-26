'use client';
import { type CSSProperties, type PointerEvent, useState } from 'react';
import { BlankText } from '@/common/components/blank-text';
import { MOUSE } from '@/common/constants/keyboard';
import { findBestStroke } from '@/modules/money/helpers/daily-sales';
import type { Stroke } from '@/modules/money/types/helpers';
import '@/modules/money/money.css';

export const DayStrokes = ({ strokes }: { strokes: Stroke[] }) => {
  const [chosen, setChosen] = useState(() => findBestStroke(strokes));
  const mostTickets = Math.max(1, ...strokes.map(({ tickets }) => tickets));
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
            <i style={{ height: `${(tickets / mostTickets) * 100}%` }} />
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
          onChange={(event) => setChosen(Number(event.target.value))}
          onPointerMove={(event) => {
            if (event.pointerType === MOUSE) {
              setChosen(strokeUnderPointer(event, strokes.length));
            }
          }}
        />
      </div>
    </div>
  );
};

const strokeUnderPointer = (
  { currentTarget, clientX }: PointerEvent<HTMLInputElement>,
  strokeCount: number,
): number => {
  const { left, width } = currentTarget.getBoundingClientRect();
  const stroke = Math.floor(((clientX - left) / width) * strokeCount);
  return Math.max(0, Math.min(strokeCount - 1, stroke));
};

export const BlankDayStrokes = () => (
  <div>
    <p className="min-h-[3em] text-lg font-semibold sm:min-h-0">
      <BlankText width="26ch" />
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
