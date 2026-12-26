import { clamp } from '@/common/helpers/clamp';
import type { Box, Camera, Point, View } from '@/common/types/helpers';

/** A seat this big is easy to hit with a thumb; there is no reason to go closer. */
export const MAX_SCALE = 44;

export const fitCamera = (box: Box, view: View, margin: number): Camera => {
  const across = Math.max(1, view.width - margin * 2) / (box.right - box.left);
  const down = Math.max(1, view.height - margin * 2) / (box.bottom - box.top);
  return {
    x: (box.left + box.right) / 2,
    y: (box.top + box.bottom) / 2,
    scale: Math.min(across, down, MAX_SCALE),
  };
};

export const toScreen = (camera: Camera, view: View, { x, y }: Point): Point => ({
  x: (x - camera.x) * camera.scale + view.width / 2,
  y: (y - camera.y) * camera.scale + view.height / 2,
});

export const toMap = (camera: Camera, view: View, { x, y }: Point): Point => ({
  x: (x - view.width / 2) / camera.scale + camera.x,
  y: (y - view.height / 2) / camera.scale + camera.y,
});

/** Where a pointer is inside `element`, in pixels. */
export const pointIn = (
  element: Element,
  { clientX, clientY }: { clientX: number; clientY: number },
): Point => {
  const { left, top } = element.getBoundingClientRect();
  return { x: clientX - left, y: clientY - top };
};

/** What was under `from` is under `to` now. `scale` is the one the map is drawn at. */
export const panCamera = (camera: Camera, scale: number, from: Point, to: Point): Camera => ({
  ...camera,
  x: camera.x - (to.x - from.x) / scale,
  y: camera.y - (to.y - from.y) / scale,
});

export const zoomAt = (camera: Camera, view: View, at: Point, scale: number): Camera => {
  const fixed = toMap(camera, view, at);
  return {
    x: fixed.x - (at.x - view.width / 2) / scale,
    y: fixed.y - (at.y - view.height / 2) / scale,
    scale,
  };
};

export const keepInside = (camera: Camera, whole: Camera, box: Box): Camera => {
  const scale = clamp(camera.scale, whole.scale, MAX_SCALE);
  // All the way out there is nothing to pan to, so the centre slides back to the middle as the view opens up
  const room = 1 - whole.scale / scale;
  const reachX = ((box.right - box.left) / 2) * room;
  const reachY = ((box.bottom - box.top) / 2) * room;
  return {
    x: clamp(camera.x, whole.x - reachX, whole.x + reachX),
    y: clamp(camera.y, whole.y - reachY, whole.y + reachY),
    scale,
  };
};

/** Zoom is even to the eye when the scale moves by ratio. */
export const interpolateCamera = (from: Camera, to: Camera, progress: number): Camera => {
  const scale = from.scale * (to.scale / from.scale) ** progress;
  // The share of the way to the target that keeps a straight zoom from swinging sideways
  const moved =
    Math.abs(to.scale / from.scale - 1) < 1e-3
      ? progress
      : (1 / from.scale - 1 / scale) / (1 / from.scale - 1 / to.scale);
  return { x: from.x + (to.x - from.x) * moved, y: from.y + (to.y - from.y) * moved, scale };
};
