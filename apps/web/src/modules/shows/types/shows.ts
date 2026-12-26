import type { Errors, EventForm } from '@/modules/shows/types/helpers';

export interface StepProps {
  /** Only those worth showing yet. */
  errors: Errors;
  /** Give a function when the change depends on what the form is by then. */
  change(part: Partial<EventForm> | ((current: EventForm) => Partial<EventForm>)): void;
  leaveField(field: string): void;
}
