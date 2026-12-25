export interface GreetedEvent {
  startsAt: Date;
  endsAt: Date | null;
  cancelledAt: Date | null;
  /** By Kataar. */
  stoppedBecause: string | null;
}
