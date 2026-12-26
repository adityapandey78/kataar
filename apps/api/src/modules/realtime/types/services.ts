import type { AvailabilityState } from '@kataar/shared';

export interface ViewerStream {
  readonly writableLength: number;
  write(chunk: Buffer | string): unknown;
  end(): unknown;
  destroy(): unknown;
}

export interface Channel {
  orgId: string;
  eventId: string;
  viewers: Set<ViewerStream>;
  state: AvailabilityState | null;
  timer: NodeJS.Timeout;
  ticks: number;
  /** So that ticks never overlap and shutdown can wait for one. */
  tickInProgress: Promise<void> | null;
}
