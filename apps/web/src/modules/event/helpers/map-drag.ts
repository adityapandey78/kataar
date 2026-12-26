import { panCamera, zoomAt } from '@/common/helpers/camera';
import type { Camera, Point, View } from '@/common/types/helpers';
import type { Drag } from '@/modules/event/types/helpers';

/** One finger keeps the map under it. Two keep it under both, which also zooms. */
export const dragCamera = (camera: Camera, view: View, { from, to, otherFinger }: Drag): Camera => {
  const start = otherFinger ? middleOf(from, otherFinger) : from;
  const end = otherFinger ? middleOf(to, otherFinger) : to;
  const zoom = otherFinger
    ? distanceBetween(to, otherFinger) / Math.max(1, distanceBetween(from, otherFinger))
    : 1;
  return zoomAt(panCamera(camera, camera.scale, start, end), view, end, camera.scale * zoom);
};

export const distanceBetween = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

const middleOf = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
