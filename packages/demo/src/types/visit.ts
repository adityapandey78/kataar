/** Short names, because all of it has to fit into a cookie of 4 kB. */
export interface DemoOrder {
  /** Counts up, and is in the ids of its hold, checkout and tickets. */
  n: number;
  /** The place of its event in the recording, which is shorter than its id. */
  event: number;
  /** Indexes on the seat map. */
  seats: number[];
  /** Standing places: the place of the section in its event, and how many. */
  standing: [section: number, quantity: number][];
  /** In seconds, like all moments here. */
  heldAt: number;
  /** Somebody has pressed "Pay". */
  hasCheckout: boolean;
  /** Null until then. Free tickets are paid when they are claimed. */
  paidAt: number | null;
  returned: boolean;
}

export interface Visit {
  /** Of which recording. The places above mean nothing in another one. */
  recording: string;
  orders: DemoOrder[];
  /** Places of events. */
  saved: number[];
  waits: number[];
  /** Places of recorded orders that the organizer gave the money back for. */
  refunded: number[];
  /** Null: as they were recorded. */
  preferences: object | null;
}
