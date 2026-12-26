import type { Placement } from '@kataar/shared';
import type { Camera, Point, View } from '@/common/types/helpers';
import type { MAP_GESTURE } from '@/modules/shows/constants/form';
import type { useShownErrors } from '@/modules/shows/hooks/use-touched-fields';
import type { useWizardSteps } from '@/modules/shows/hooks/use-wizard-steps';
import type { MapEditing } from '@/modules/shows/types/components';
import type {
  DrawnSection,
  EventForm,
  MapDrawing,
  SaveOutcome,
} from '@/modules/shows/types/helpers';
import type { EventWizardProps } from '@/modules/shows/types/pages';
import type { Venue, WhichDates } from '@/modules/shows/types/services';
import type { StepProps } from '@/modules/shows/types/shows';

export interface HistoryEntry {
  /** One before the first: whoever arrives here is on the way out. */
  floor?: boolean;
  inside?: boolean;
}

export interface ScopeQuestion {
  answer(scope: WhichDates): void;
  cancel(): void;
}

export interface DrawingStep {
  drawing: MapDrawing;
  /** What was changed. Several changes of the same thing in a row are one step: a slider sends dozens. */
  what: string;
}

export type PointerGesture = { start: Point; hasMoved: boolean } & (
  | { kind: typeof MAP_GESTURE.MOVE; part: string; offset: Point }
  | { kind: typeof MAP_GESTURE.TURN; section: DrawnSection; middle: Point }
  | { kind: typeof MAP_GESTURE.LOOK; camera: Camera }
);

export interface DrawingGestureOptions {
  drawing: MapDrawing;
  settledDrawing: MapDrawing;
  editing: MapEditing | null;
  chosenSection: DrawnSection | undefined;
  chosenPlacement: Placement | undefined;
  /** Null until the size of the map is known. */
  camera: Camera | null;
  view: View | null;
  isZoomedIn: boolean;
  onCameraMove(camera: Camera): void;
}

export interface VenueDraftOptions extends Pick<StepProps, 'change'> {
  chosenVenueId: string | null;
  loadedVenues: Venue[] | undefined;
  loadError: string | null;
  onRetryVenues(): unknown;
  shownErrors: ReturnType<typeof useShownErrors>;
}

export interface SaveEventOptions
  extends Pick<EventWizardProps, 'draft' | 'passFor'>, Pick<StepProps, 'leaveField'> {
  form: EventForm;
  venue: Venue | null;
  isChanged: boolean;
  /** So many coming dates of its series are draftCount, this one included. */
  draftCount: number;
  steps: Pick<ReturnType<typeof useWizardSteps>, 'setNow' | 'refreshNow'>;
  /** Right before the event's own page opens. */
  onSaved(): void;
}

export interface SavedEvent {
  id: string;
  outcome: SaveOutcome;
}

export interface SaveRefusal {
  text: string;
  /** It may have been saved after all. */
  lookUnderDrafts: boolean;
}
