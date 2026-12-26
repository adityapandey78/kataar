export interface GreetedEvent {
  startsAt: Date;
  endsAt: Date | null;
  cancelledAt: Date | null;
  stoppedBecause: string | null;
}
