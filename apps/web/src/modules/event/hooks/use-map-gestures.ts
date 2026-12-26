'use client';
import { type PointerEvent, type RefObject, useEffect, useRef } from 'react';
import { pointIn, zoomAt } from '@/common/helpers/camera';
import type { Point } from '@/common/types/helpers';
import { TAP_SLOP } from '@/modules/event/constants/seat-map';
import { distanceBetween, dragCamera } from '@/modules/event/helpers/map-drag';
import type { VenueMapScene } from '@/modules/event/types/helpers';
import type { MapCamera } from '@/modules/event/types/hooks';

export const useMapGestures = (
  host: RefObject<HTMLElement | null>,
  scene: RefObject<VenueMapScene | null>,
  { camera, view, jumpTo, stopGliding }: MapCamera,
  { onTap, onHover }: { onTap(point: Point): void; onHover(point: Point): void },
) => {
  const pointers = useRef(new Map<number, Point>());
  /** Of all fingers since the first came down, in pixels. */
  const travelled = useRef(0);

  // React's own wheel listener cannot stop the page from zooming
  useEffect(() => {
    const element = host.current;
    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) {
        return; // a plain scroll belongs to the page; a trackpad pinch arrives as ctrl
      }
      event.preventDefault();
      if (!scene.current) {
        return;
      }
      jumpTo(
        zoomAt(
          camera.current,
          view.current,
          pointIn(element!, event),
          camera.current.scale * Math.exp(-event.deltaY * 0.01),
        ),
      );
    };
    element?.addEventListener('wheel', handleWheel, { passive: false });
    return () => element?.removeEventListener('wheel', handleWheel);
  }, [host, scene, camera, view, jumpTo]);

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || !scene.current) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pointers.current.size === 0) {
      travelled.current = 0;
    }
    pointers.current.set(event.pointerId, pointIn(event.currentTarget, event));
    stopGliding();
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!scene.current) {
      return;
    }
    const to = pointIn(event.currentTarget, event);
    const from = pointers.current.get(event.pointerId);
    if (!from) {
      return onHover(to);
    }
    const otherFinger = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, to);
    travelled.current += distanceBetween(from, to);
    if (travelled.current >= TAP_SLOP) {
      jumpTo(dragCamera(camera.current, view.current, { from, to, otherFinger }));
    }
  };

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const wasDown = pointers.current.delete(event.pointerId);
    if (wasDown && pointers.current.size === 0 && travelled.current < TAP_SLOP) {
      onTap(pointIn(event.currentTarget, event));
    }
  };

  const onPointerCancel = (event: PointerEvent<HTMLElement>) => {
    pointers.current.delete(event.pointerId);
  };

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel };
};
