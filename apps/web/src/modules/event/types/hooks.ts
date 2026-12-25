import type { Viewer } from '@/common/types/viewer';
import type { Problem } from '@/modules/event/types/event';

export interface Options {
  /** Not for an event with a waiting room: its gate says when it opens. */
  running: boolean;
  lookAgain(withinMs: number): void;
}

export interface UseRoomOptions {
  running: boolean;
  viewer: Viewer;
  /** Whether it is known who is looking. */
  asked: boolean;
  onClosed(): void;
  /** Something is not as the event says: asks for it again. */
  lookAgain(withinMs?: number): void;
  onSignedOut(): void;
  /** Null once it is no longer true. */
  onError(problem: Problem | null): void;
  /** Sends a request, and once more with a solved check when the API asks for one. */
  passing<Answer>(send: (check?: string) => Promise<Answer>): Promise<Answer>;
}
