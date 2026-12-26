import type { MediaKind } from '@kataar/shared';
import type { mailQueue, mediaFiles, mediaQueue, webhookQueue } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';

export type Queue = typeof mediaQueue;

export type Queued = Queue['$inferSelect'];

export type Problem = NonNullable<(typeof mediaFiles.$inferSelect)['problem']>;

export type Checked =
  { problem: Problem } | { problem: null; width: number; height: number; seconds?: number };

export interface FileWork {
  kind: MediaKind;
  /** Longer than one takes. A worker that dies with one in hand leaves it to the next one after this. */
  leaseMs: number;
  /** Null: not on this machine, which only deletes. */
  check: ((id: string, folder: string) => Promise<Checked>) | null;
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
