export interface BatchLine {
  batchId: string;
  /** Null for a batch without a number. */
  bucketId: string | null;
  quantity: number;
  priceMinor: number;
}

export interface Want {
  quantity: number;
  now: Date;
  isBuyer: boolean;
  /** Tickets in holds that ran out were taken back already, as far as that worked. */
  isLastTry: boolean;
}

// What holds have already taken.

export interface HeldSeats {
  id: string;
  seatIds: string[];
}
