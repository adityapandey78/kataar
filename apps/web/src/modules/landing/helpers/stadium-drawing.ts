import { fitCamera, interpolateCamera } from '@/common/helpers/camera';
import { boxAround, seatPosition } from '@/common/helpers/seat-geometry';
import { FIELD_RADIUS } from '@/common/helpers/stadium';
import type { Box, Camera, PlacedSection, View } from '@/common/types/helpers';
import { placeStadium } from '@/modules/landing/helpers/stadium';
import type { StadiumDrawing } from '@/modules/landing/types/components';

const TIER_COLOURS: Record<string, string> = {
  Lower: '#2440e0',
  Club: '#e5371f',
  Upper: '#14614a',
};
const LINE_COLOUR = '#0a090b';
const SEAT_SIZE = 0.88;
const MAX_PIXEL_RATIO = 2;
const FRONT_Y = 74;
const FRONT_WIDTH = 9;
const MARGIN_AROUND_GROUND = 20;

export const buildStadiumDrawing = (): StadiumDrawing => {
  const { sections } = placeStadium();
  return {
    box: boxAround(sections.flatMap(({ outline }) => outline)),
    blocks: sections.map((section) => ({
      section,
      seats: traceSeats(section),
      colour: TIER_COLOURS[section.id.split('-')[0]!]!,
    })),
  };
};

const traceSeats = ({ rows, placement }: PlacedSection): Path2D => {
  const path = new Path2D();
  rows.forEach((row, rowIndex) => {
    for (let seatIndex = 0; seatIndex < row.seats; seatIndex++) {
      const { x, y, rotation } = seatPosition(placement, rows, rowIndex, seatIndex);
      const cos = (Math.cos(rotation) * SEAT_SIZE) / 2;
      const sin = (Math.sin(rotation) * SEAT_SIZE) / 2;
      path.moveTo(x - cos + sin, y - sin - cos);
      path.lineTo(x + cos + sin, y + sin - cos);
      path.lineTo(x + cos - sin, y + sin + cos);
      path.lineTo(x - cos - sin, y - sin + cos);
      path.closePath();
    }
  });
  return path;
};

/** `zoomedOut` goes from 0, a few seats, to 1, the whole ground. */
export const paintStadium = (
  canvas: HTMLCanvasElement,
  { box, blocks }: StadiumDrawing,
  zoomedOut: number,
) => {
  const context = canvas.getContext('2d');
  if (!context) {
    return;
  }
  const view: View = { width: canvas.clientWidth, height: canvas.clientHeight };
  const upClose: Camera = { x: 0, y: FRONT_Y, scale: view.width / FRONT_WIDTH };
  const wholeGround = fitCamera(box, view, MARGIN_AROUND_GROUND);
  const camera = interpolateCamera(upClose, wholeGround, zoomedOut);

  pointCamera(context, view, camera);
  context.strokeStyle = LINE_COLOUR;
  context.lineWidth = 1.5 / camera.scale;
  context.beginPath();
  context.arc(0, 0, FIELD_RADIUS, 0, Math.PI * 2);
  context.stroke();
  for (const { section, seats, colour } of blocks) {
    if (isInView(section.box, camera, view)) {
      context.fillStyle = colour;
      context.fill(seats);
    }
  }
};

/** Empties the canvas as well, because it gets its size anew. */
const pointCamera = (context: CanvasRenderingContext2D, view: View, { x, y, scale }: Camera) => {
  const pixelRatio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
  context.canvas.width = view.width * pixelRatio;
  context.canvas.height = view.height * pixelRatio;
  context.setTransform(
    scale * pixelRatio,
    0,
    0,
    scale * pixelRatio,
    (view.width / 2 - x * scale) * pixelRatio,
    (view.height / 2 - y * scale) * pixelRatio,
  );
};

const isInView = (
  { left, right, top, bottom }: Box,
  { x, y, scale }: Camera,
  view: View,
): boolean => {
  const halfWidth = view.width / 2 / scale;
  const halfHeight = view.height / 2 / scale;
  return (
    right >= x - halfWidth &&
    left <= x + halfWidth &&
    bottom >= y - halfHeight &&
    top <= y + halfHeight
  );
};
