'use client';
import { useState } from 'react';
import type { MapDrawing } from '@/modules/shows/helpers/venue-map';

/** More than anyone takes back. */
const KEPT_STEPS = 100;

interface Step {
  drawing: MapDrawing;
  /** What was changed. Several changes of the same thing in a row are one step: a slider sends dozens. */
  what: string;
}

/** The map while it is drawn, with a way back. */
export const useDrawing = (initial: MapDrawing) => {
  const [steps, setSteps] = useState<Step[]>([{ drawing: initial, what: 'start' }]);
  /** While something is dragged. It becomes a step when it is let go. */
  const [dragged, setDragged] = useState<MapDrawing | null>(null);
  const last = steps.at(-1)!;
  return {
    drawing: dragged ?? last.drawing,
    /** Without what is being dragged. */
    settled: last.drawing,
    canUndo: steps.length > 1,
    change(drawing: MapDrawing, what: string) {
      setDragged(null);
      setSteps((before) => [
        ...(before.length > 1 && before.at(-1)!.what === what
          ? before.slice(0, -1)
          : before.slice(-KEPT_STEPS)),
        { drawing, what },
      ]);
    },
    drag: setDragged,
    /** What comes next is a step of its own, so that Undo can stop here. */
    keep: () => setSteps((before) => [...before.slice(0, -1), { ...before.at(-1)!, what: 'kept' }]),
    undo: () => setSteps((before) => (before.length > 1 ? before.slice(0, -1) : before)),
    startAgain: (drawing: MapDrawing) => setSteps([{ drawing, what: 'start' }]),
  };
};
