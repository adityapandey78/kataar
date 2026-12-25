/** Input of a workflow and stored with it: do not rename its fields. */
export interface PayoutOrder {
  orgId: string;
  payoutId: string;
}

/** What an event still has to be paid. Negative when its tickets were refunded after it was paid out. */
export interface OwedEvent {
  event: {
    id: string;
    name: string;
    startsAt: Date;
    overAt: Date;
    timezone: string;
    stopped: boolean;
  };
  amountMinor: number;
}
