export interface BatchLine {
  batchId: string;
  /** Null for a batch without a number. */
  bucketId: string | null;
  quantity: number;
  priceMinor: number;
}

export interface HeldSeats {
  id: string;
  seatIds: string[];
}
