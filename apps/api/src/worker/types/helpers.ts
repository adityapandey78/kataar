import type { Logger } from '@nestjs/common';
import type { PictureProblem, VideoProblem } from '@kataar/shared';
import type { DomainEvent } from '@/common/events/domain-events.js';

export interface Follower {
  /** Each name reads every event for itself. */
  name: string;
  brokers: string[];
  logger: Logger;
  signal: AbortSignal;
  /** Called again, with one more try, for as long as it throws: every later event waits, so throw only for an outage. */
  handle(event: DomainEvent, tries: number): Promise<void>;
}

export interface DrawnFile {
  name: string;
  type: string;
  body: Buffer;
}

export type Drawn =
  | { problem: PictureProblem }
  | { problem: null; width: number; height: number; files: DrawnFile[] };

export interface Limits {
  /** Ends it at once, and then this throws what the signal says. */
  signal: AbortSignal;
  memoryMb: number;
}

export interface VideoTools {
  ffmpeg: string;
  ffprobe: string;
}

export type MadeVideo =
  | { problem: VideoProblem }
  | { problem: null; width: number; height: number; seconds: number; video: Buffer; still: Buffer };

export interface Options {
  tools: VideoTools;
  /** Ends the work, however far it is. */
  signal: AbortSignal;
  memoryMb?: number;
}
