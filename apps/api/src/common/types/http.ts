export interface RequestLimit {
  /** What is counted, and for whom. */
  key: string;
  limit: number;
  /** A minute when left out. */
  windowSeconds?: number;
  message: string;
}
