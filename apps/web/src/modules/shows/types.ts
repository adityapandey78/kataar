import type { Errors, EventForm } from '@/modules/shows/helpers/event-form';

export interface StepProps {
  /** Only those worth showing yet. */
  errors: Errors;
  change(part: Partial<EventForm>): void;
  /** From now on, what is wrong with this field is said. */
  leaveField(field: string): void;
}
