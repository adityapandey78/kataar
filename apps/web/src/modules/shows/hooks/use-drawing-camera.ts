'use client';
import { useEffect, useRef, useState } from 'react';
import { fitCamera, keepInside } from '@/common/helpers/camera';
import type { Box, Camera, Point, View } from '@/common/types/helpers';

const MARGIN_PX = 28;
/** Room to move things before the map has to be drawn smaller, as a share of its size. */
const FRAME_AIR = 0.12;
/** A frame this many times larger than what is drawn is left over from something that was far out. */
const TOO_WIDE = 2.5;

export const useDrawingCamera = (drawingBox: Box) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View | null>(null);
  const [closeUp, setCloseUp] = useState<Camera | null>(null);

  // Follows what is drawn only when it has to: the map would jump each time something is let go
  const [frame, setFrame] = useState(() => withAir(drawingBox));
  const isFrameTooWide = sizeOf(frame) > sizeOf(drawingBox) * TOO_WIDE;
  if (!isWithin(drawingBox, frame) || isFrameTooWide) {
    setFrame(withAir(drawingBox));
  }

  useEffect(() => {
    const element = hostRef.current!;
    const watcher = new ResizeObserver(() =>
      setView({ width: element.clientWidth, height: element.clientHeight }),
    );
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);

  const wholeMap = view && fitCamera(frame, view, MARGIN_PX);
  const camera = wholeMap && (closeUp ? keepInside(closeUp, wholeMap, frame) : wholeMap);

  const zoomBy = (factor: number, target: Point | null) => {
    if (!camera || !wholeMap) {
      return;
    }
    const next = keepInside(
      {
        ...camera,
        ...(factor > 1 && target && { x: target.x, y: target.y }),
        scale: camera.scale * factor,
      },
      wholeMap,
      frame,
    );
    const isCloser = next.scale > wholeMap.scale * 1.02;
    setCloseUp(isCloser ? next : null);
  };

  return {
    hostRef,
    view,
    camera,
    frame,
    isZoomedIn: closeUp !== null,
    moveCamera: setCloseUp,
    zoomBy,
  };
};

const sizeOf = ({ left, right, top, bottom }: Box) => Math.max(right - left, bottom - top);

const withAir = (box: Box): Box => {
  const air = sizeOf(box) * FRAME_AIR;
  return {
    left: box.left - air,
    right: box.right + air,
    top: box.top - air,
    bottom: box.bottom + air,
  };
};

const isWithin = (box: Box, frame: Box) =>
  box.left >= frame.left &&
  box.right <= frame.right &&
  box.top >= frame.top &&
  box.bottom <= frame.bottom;
