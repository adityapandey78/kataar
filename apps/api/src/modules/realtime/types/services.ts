import type { AvailabilityState } from '@kataar/shared';

/** The part of a response stream this needs (Node's ServerResponse). */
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
  /** The tick in progress, so ticks never overlap and shutdown can wait for it. */
  current: Promise<void> | null;
}
