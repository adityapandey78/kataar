export interface RequestLimit {
  key: string;
  limit: number;
  /** A minute when left out. */
  windowSeconds?: number;
  message: string;
}
