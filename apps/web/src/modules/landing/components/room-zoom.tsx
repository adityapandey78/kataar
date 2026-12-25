'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { between, type Camera, fit } from '@/common/helpers/camera';
import { formatCount } from '@/common/helpers/format';
import {
  type Box,
  boxAround,
  type PlacedSection,
  seatPosition,
} from '@/common/helpers/seat-geometry';
import { FIELD_RADIUS } from '@/common/helpers/stadium';
import { stadium } from '@/modules/landing/helpers/stadium';
import { useVisible } from '@/modules/landing/hooks/use-visible';

const STEPS = 1_000;
const INKS: Record<string, string> = { Lower: '#2440e0', Club: '#e5371f', Upper: '#14614a' };
const SEAT = 0.88;

interface Ground {
  box: Box;
  blocks: { section: PlacedSection; seats: Path2D; count: number; ink: string }[];
}

const ground = (): Ground => {
  const { sections } = stadium();
  const blocks = sections.map((section) => {
    const seats = new Path2D();
    let count = 0;
    section.rows.forEach((row, r) => {
      for (let seat = 0; seat < row.seats; seat++, count++) {
        const { x, y, rotation } = seatPosition(section.placement, section.rows, r, seat);
        const [cos, sin] = [(Math.cos(rotation) * SEAT) / 2, (Math.sin(rotation) * SEAT) / 2];
        seats.moveTo(x - cos + sin, y - sin - cos);
        seats.lineTo(x + cos + sin, y + sin - cos);
        seats.lineTo(x + cos - sin, y + sin + cos);
        seats.lineTo(x - cos - sin, y - sin + cos);
        seats.closePath();
      }
    });
    return { section, seats, count, ink: INKS[section.id.split('-')[0]!]! };
  });
  return { box: boxAround(sections.flatMap(({ outline }) => outline)), blocks };
};

/** One drawing, from a few seats to a whole cricket ground. */
export const RoomZoom = ({ seatCount }: { seatCount: number }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<Ground>(null);
  const [frame, near] = useVisible<HTMLDivElement>();
  const [zoom, setZoom] = useState(STEPS);

  const draw = useCallback((at: number) => {
    const element = canvas.current;
    const paint = element?.getContext('2d');
    if (!element || !paint) {
      return;
    }
    drawing.current ??= ground();
    const { box, blocks } = drawing.current;
    const pixels = Math.min(devicePixelRatio, 2);
    const view = { width: element.clientWidth, height: element.clientHeight };
    element.width = view.width * pixels;
    element.height = view.height * pixels;
    const front: Camera = { x: 0, y: 72 + 2, scale: view.width / 9 };
    const { x, y, scale } = between(front, fit(box, view, 20), at / STEPS);
    paint.setTransform(
      scale * pixels,
      0,
      0,
      scale * pixels,
      (view.width / 2 - x * scale) * pixels,
      (view.height / 2 - y * scale) * pixels,
    );
    paint.strokeStyle = '#0a090b';
    paint.lineWidth = 1.5 / scale;
    paint.beginPath();
    paint.arc(0, 0, FIELD_RADIUS, 0, Math.PI * 2);
    paint.stroke();
    const [halfWidth, halfHeight] = [view.width / 2 / scale, view.height / 2 / scale];
    for (const { section, seats, ink } of blocks) {
      const { left, right, top, bottom } = section.box;
      if (
        right < x - halfWidth ||
        left > x + halfWidth ||
        bottom < y - halfHeight ||
        top > y + halfHeight
      ) {
        continue;
      }
      paint.fillStyle = ink;
      paint.fill(seats);
    }
  }, []);

  useEffect(() => {
    if (!near) {
      return;
    }
    const request = requestAnimationFrame(() => draw(zoom));
    return () => cancelAnimationFrame(request);
  }, [near, zoom, draw]);

  useEffect(() => {
    if (!near || !canvas.current) {
      return;
    }
    const watcher = new ResizeObserver(() => draw(zoom));
    watcher.observe(canvas.current);
    return () => watcher.disconnect();
  }, [near, zoom, draw]);

  return (
    <div ref={frame}>
      <canvas ref={canvas} className="aspect-square w-full rounded-xl bg-[#ece4d4]">
        An example cricket ground with {formatCount(seatCount)} seats, each one drawn.
      </canvas>
      <label className="mt-5 flex items-center gap-4 text-lg font-bold">
        Up close
        <input
          type="range"
          min="0"
          max={STEPS}
          value={zoom}
          aria-label="Zoom from a few seats to the whole ground"
          aria-valuetext={
            zoom === STEPS
              ? 'The whole ground'
              : `${Math.round((zoom / STEPS) * 100)}% of the way out`
          }
          className="land-range"
          onChange={({ target }) => setZoom(Number(target.value))}
        />
        Whole ground
      </label>
    </div>
  );
};
