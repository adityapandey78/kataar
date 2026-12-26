import type { MediaKind } from '@kataar/shared';
import type { mailQueue, mediaFiles, mediaQueue, webhookQueue } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';

/** Two tables with the same columns, one for each kind. */
export type Queue = typeof mediaQueue;

export type Queued = Queue['$inferSelect'];

export type Problem = NonNullable<(typeof mediaFiles.$inferSelect)['problem']>;

/** Why it is refused, or what the event's page has to know of it. */
export type Checked =
  { problem: Problem } | { problem: null; width: number; height: number; seconds?: number };

/** What there is to do for one kind of file. */
export interface FileWork {
  kind: MediaKind;
  /** Longer than one takes. A worker that dies with one in hand leaves it to the next one after this. */
  leaseMs: number;
  /** Looks at a file that arrived, and publishes what comes of it in this folder. Null: not on this machine, which only deletes. */
  check: ((id: string, folder: string) => Promise<Checked>) | null;
  /** Whether something shows it. */
  isUsed(tx: Tx, id: string): Promise<boolean>;
}

export type MailSenderQueued = typeof mailQueue.$inferSelect;

export type About = { eventId: string; userId: string };

export type WebhookSenderQueued = typeof webhookQueue.$inferSelect;

export interface DeliveryAttempt {
  tries: number;
  /** Null: no answer came. */
  responseStatus: number | null;
  triedAt: Date;
}
