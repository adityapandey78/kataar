'use client';
import { useState } from 'react';
import type { MapDrawing } from '@/modules/shows/types/helpers';
import type { DrawingStep } from '@/modules/shows/types/hooks';

/** More than anyone takes back. */
const MAX_UNDO_STEPS = 100;

export const useDrawing = (initial: MapDrawing) => {
  const [steps, setSteps] = useState<DrawingStep[]>([{ drawing: initial, what: 'start' }]);
  const [draggedDrawing, setDraggedDrawing] = useState<MapDrawing | null>(null);
  const lastStep = steps.at(-1)!;

  const change = (drawing: MapDrawing, what: string) => {
    setDraggedDrawing(null);
    setSteps((before) => {
      const continuesLastStep = before.length > 1 && before.at(-1)!.what === what;
      const stepsToKeep = continuesLastStep ? before.slice(0, -1) : before.slice(-MAX_UNDO_STEPS);
      return [...stepsToKeep, { drawing, what }];
    });
  };
  return {
    drawing: draggedDrawing ?? lastStep.drawing,
    settledDrawing: lastStep.drawing,
    canUndo: steps.length > 1,
    change,
    drag: setDraggedDrawing,
    /** What comes next is a step of its own, so that Undo can stop here. */
    closeStep: () =>
      setSteps((before) => [...before.slice(0, -1), { ...before.at(-1)!, what: 'kept' }]),
    undo: () => setSteps((before) => (before.length > 1 ? before.slice(0, -1) : before)),
    startAgain: (drawing: MapDrawing) => setSteps([{ drawing, what: 'start' }]),
  };
};
