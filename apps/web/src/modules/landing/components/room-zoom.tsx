'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { formatCount } from '@/common/helpers/format';
import { buildStadiumDrawing, paintStadium } from '@/modules/landing/helpers/stadium-drawing';
import { useVisible } from '@/modules/landing/hooks/use-visible';
import type { StadiumDrawing } from '@/modules/landing/types/components';

const WHOLE_GROUND = 1_000;

export const RoomZoom = ({ seatCount }: { seatCount: number }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef<StadiumDrawing>(null);
  const [frameRef, isVisible] = useVisible<HTMLDivElement>();
  const [zoom, setZoom] = useState(WHOLE_GROUND);

  const paint = useCallback((zoomNow: number) => {
    if (!canvasRef.current) {
      return;
    }
    // Only now: it is large, and many never come this far down the page
    drawingRef.current ??= buildStadiumDrawing();
    paintStadium(canvasRef.current, drawingRef.current, zoomNow / WHOLE_GROUND);
  }, []);

  useEffect(() => {
    if (!isVisible) {
      return;
    }
    const request = requestAnimationFrame(() => paint(zoom));
    return () => cancelAnimationFrame(request);
  }, [isVisible, zoom, paint]);

  useEffect(() => {
    if (!isVisible || !canvasRef.current) {
      return;
    }
    const observer = new ResizeObserver(() => paint(zoom));
    observer.observe(canvasRef.current);
    return () => observer.disconnect();
  }, [isVisible, zoom, paint]);

  return (
    <div ref={frameRef}>
      <canvas ref={canvasRef} className="aspect-square w-full rounded-xl bg-[#ece4d4]">
        An example cricket ground with {formatCount(seatCount)} seats, each one drawn.
      </canvas>
      <label className="mt-5 flex items-center gap-4 text-lg font-bold">
        Up close
        <input
          type="range"
          min="0"
          max={WHOLE_GROUND}
          value={zoom}
          aria-label="Zoom from a few seats to the whole ground"
          aria-valuetext={
            zoom === WHOLE_GROUND
              ? 'The whole ground'
              : `${Math.round((zoom / WHOLE_GROUND) * 100)}% of the way out`
          }
          className="land-range"
          onChange={({ target }) => setZoom(Number(target.value))}
        />
        Whole ground
      </label>
    </div>
  );
};
