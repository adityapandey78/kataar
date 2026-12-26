'use client';
import { type RefObject, useCallback, useRef, useState } from 'react';
import { fitCamera, interpolateCamera, keepInside } from '@/common/helpers/camera';
import { prefersReducedMotion } from '@/common/helpers/motion';
import type { Box, Camera, View } from '@/common/types/helpers';
import { GLIDE_MS, MAP_MARGIN, WHOLE_TOLERANCE } from '@/modules/event/constants/seat-map';
import type { VenueMapScene } from '@/modules/event/types/helpers';

/** The camera lives outside React: it changes on every frame of a gesture, and only the canvas needs to know. `onMove` hears that something else is under the mouse now. */
export const useMapCamera = (
  box: Box,
  scene: RefObject<VenueMapScene | null>,
  onMove: () => void,
) => {
  const view = useRef<View>({ width: 1, height: 1 });
  // From further away than any venue needs, so that the first size it gets shows the whole of it. A stadium on a phone needs less than 1
  const camera = useRef<Camera>({ x: 0, y: 0, scale: 0 });
  const frame = useRef(0);
  const glide = useRef<{ from: Camera; to: Camera; startedAt: number } | null>(null);
  const [isZoomed, setIsZoomed] = useState(false);

  const fitWhole = useCallback(() => fitCamera(box, view.current, MAP_MARGIN), [box]);
  const isWholeShown = useCallback(
    () => camera.current.scale <= fitWhole().scale * WHOLE_TOLERANCE,
    [fitWhole],
  );

  const redraw = useCallback(() => {
    if (frame.current !== 0) {
      return;
    }
    const paint = (now: number) => {
      frame.current = 0;
      if (glide.current) {
        const { from, to, startedAt } = glide.current;
        const progress = Math.min(1, Math.max(0, now - startedAt) / GLIDE_MS);
        camera.current = interpolateCamera(from, to, 1 - (1 - progress) ** 3);
        if (progress < 1) {
          frame.current = requestAnimationFrame(paint);
        } else {
          glide.current = null;
        }
      }
      scene.current?.draw(camera.current);
      setIsZoomed(!isWholeShown());
    };
    frame.current = requestAnimationFrame(paint);
  }, [scene, isWholeShown]);

  const cancelRedraw = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
  }, []);

  const stopGliding = () => {
    glide.current = null;
  };

  const jumpTo = useCallback(
    (next: Camera) => {
      glide.current = null;
      camera.current = keepInside(next, fitWhole(), box);
      onMove();
      redraw();
    },
    [box, fitWhole, onMove, redraw],
  );

  const glideTo = (next: Camera) => {
    if (prefersReducedMotion()) {
      return jumpTo(next);
    }
    glide.current = {
      from: camera.current,
      to: keepInside(next, fitWhole(), box),
      startedAt: performance.now(),
    };
    onMove();
    redraw();
  };

  /** Whoever saw the whole venue sees all of it at the new size too. */
  const resize = useCallback(
    (next: View) => {
      const showedWhole = isWholeShown();
      view.current = next;
      scene.current?.resize(next);
      jumpTo(showedWhole ? fitWhole() : camera.current);
    },
    [scene, isWholeShown, fitWhole, jumpTo],
  );

  return {
    camera,
    view,
    isZoomed,
    isWholeShown,
    fitWhole,
    redraw,
    cancelRedraw,
    stopGliding,
    jumpTo,
    glideTo,
    resize,
  };
};
