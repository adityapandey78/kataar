import type { MapDrawing } from '@/modules/shows/types/helpers';
import type { WhichDates } from '@/modules/shows/types/services';

export interface Asked {
  /** Grows each time something else on the page asks for the form. */
  asked?: number;
  open(): void;
}

export interface Asking {
  answer(which: WhichDates): void;
  stop(): void;
}

/** Marks the entries of the browser's history that belong to the guarded page. */
export interface Entry {
  /** One before the first: whoever arrives here is on the way out. */
  floor?: boolean;
  inside?: boolean;
}

export interface Step {
  drawing: MapDrawing;
  /** What was changed. Several changes of the same thing in a row are one step: a slider sends dozens. */
  what: string;
}
