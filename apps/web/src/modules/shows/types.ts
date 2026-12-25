import type { Errors, EventForm } from '@/modules/shows/helpers/event-form';

export interface StepProps {
  /** Only those worth showing yet. */
  errors: Errors;
  /** As a function: from what the form is by then. */
  change(part: Partial<EventForm> | ((now: EventForm) => Partial<EventForm>)): void;
  /** From now on, what is wrong with this field is said. */
  leaveField(field: string): void;
}
