'use client';
import { type KeyboardEvent, type PointerEvent, useRef, useState } from 'react';
import { panCamera, pointIn, toMap } from '@/common/helpers/camera';
import { sectionCentre } from '@/common/helpers/seat-geometry';
import type { Point } from '@/common/types/helpers';
import { MAP_GESTURE } from '@/modules/shows/constants/form';
import { getAngleToward, movePart, STAGE, turnSection } from '@/modules/shows/helpers/venue-map';
import type { MapDrawing } from '@/modules/shows/types/helpers';
import type { DrawingGestureOptions, PointerGesture } from '@/modules/shows/types/hooks';

/** A pointer that moved less than this pressed, and did not drag. */
const DRAG_THRESHOLD_PX = 4;
/** How far an arrow key moves a part, in seats. */
const ARROW_STEP = 0.5;
const ARROW_STEP_WITH_SHIFT = 5;
const ARROWS: Readonly<Record<string, Point>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/** The arrow keys move the chosen part. */
export const useDrawingGestures = ({
  drawing,
  settledDrawing,
  editing,
  chosenSection,
  chosenPlacement,
  camera,
  view,
  isZoomedIn,
  onCameraMove,
}: DrawingGestureOptions) => {
  const gestureRef = useRef<PointerGesture | null>(null);
  const [isTurning, setIsTurning] = useState(false);

  const findGesture = (
    pressed: Element,
    start: Point,
    startOnMap: Point,
  ): PointerGesture | null => {
    const common = { start, hasMoved: false };
    if (editing && chosenSection && chosenPlacement && pressed.closest('[data-turn]')) {
      const middle = sectionCentre(chosenSection.rows, chosenPlacement);
      return { kind: MAP_GESTURE.TURN, section: chosenSection, middle, ...common };
    }
    const part = editing && pressed.closest<SVGElement>('[data-part]')?.dataset.part;
    if (part) {
      const place = part === STAGE ? settledDrawing.stage : settledDrawing.placements[part];
      if (!place) {
        return null;
      }
      const offset = { x: place.x - startOnMap.x, y: place.y - startOnMap.y };
      return { kind: MAP_GESTURE.MOVE, part, offset, ...common };
    }
    return isZoomedIn && camera ? { kind: MAP_GESTURE.LOOK, camera, ...common } : null;
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const isMainPress = event.button === 0 && event.isPrimary;
    if (!isMainPress || !camera || !view || !(event.target instanceof Element)) {
      return;
    }
    const start = pointIn(event.currentTarget, event);
    const gesture = findGesture(event.target, start, toMap(camera, view, start));
    if (!gesture) {
      return;
    }
    if (gesture.kind === MAP_GESTURE.TURN) {
      setIsTurning(true);
    }
    if (gesture.kind === MAP_GESTURE.MOVE) {
      editing?.onChoose(gesture.part);
    }
    gestureRef.current = gesture;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || !event.isPrimary || !camera || !view) {
      return;
    }
    const { start } = gesture;
    const pointer = pointIn(event.currentTarget, event);
    if (
      !gesture.hasMoved &&
      Math.hypot(pointer.x - start.x, pointer.y - start.y) < DRAG_THRESHOLD_PX
    ) {
      return;
    }
    gesture.hasMoved = true;
    if (gesture.kind === MAP_GESTURE.LOOK) {
      return onCameraMove(panCamera(gesture.camera, camera.scale, start, pointer));
    }
    editing?.onDrag(applyGesture(settledDrawing, gesture, toMap(camera, view, pointer)));
  };

  const finishGesture = (event: PointerEvent<SVGSVGElement>, keepsChange: boolean) => {
    const gesture = gestureRef.current;
    if (!gesture || !event.isPrimary) {
      return;
    }
    gestureRef.current = null;
    setIsTurning(false);
    const changed =
      gesture.hasMoved && camera && view
        ? applyGesture(
            settledDrawing,
            gesture,
            toMap(camera, view, pointIn(event.currentTarget, event)),
          )
        : null;
    if (changed && keepsChange) {
      // A step of its own for each time something is dragged
      editing?.onChange(changed, `drag ${event.timeStamp}`);
    } else {
      editing?.onDrag(null);
    }
  };

  return {
    isTurning,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: (event: PointerEvent<SVGSVGElement>) => finishGesture(event, true),
      onPointerCancel: (event: PointerEvent<SVGSVGElement>) => finishGesture(event, false),
      onKeyDown: (event: KeyboardEvent) =>
        movePartByArrow(event, drawing, editing, chosenPlacement),
    },
  };
};

const movePartByArrow = (
  event: KeyboardEvent,
  drawing: MapDrawing,
  editing: DrawingGestureOptions['editing'],
  chosenPlacement: DrawingGestureOptions['chosenPlacement'],
) => {
  const arrow = ARROWS[event.key];
  const chosenPart = editing?.chosenPart;
  const place = chosenPart === STAGE ? drawing.stage : chosenPlacement;
  const isShortcut = event.metaKey || event.ctrlKey || event.altKey;
  if (!arrow || !editing || !chosenPart || !place || isShortcut) {
    return;
  }
  event.preventDefault();
  const step = event.shiftKey ? ARROW_STEP_WITH_SHIFT : ARROW_STEP;
  const target = arrow.x === 0 ? { y: place.y + arrow.y * step } : { x: place.x + arrow.x * step };
  editing.onChange(movePart(drawing, chosenPart, target), `move ${chosenPart}`);
};

/** The drawing with the pointer at this point of the map. Null when only the camera moves. */
const applyGesture = (
  drawing: MapDrawing,
  gesture: PointerGesture,
  pointer: Point,
): MapDrawing | null => {
  switch (gesture.kind) {
    case MAP_GESTURE.MOVE: {
      const { part, offset } = gesture;
      return movePart(drawing, part, { x: pointer.x + offset.x, y: pointer.y + offset.y });
    }
    case MAP_GESTURE.TURN:
      return turnSection(drawing, gesture.section, getAngleToward(gesture.middle, pointer));
    case MAP_GESTURE.LOOK:
      return null;
  }
};
