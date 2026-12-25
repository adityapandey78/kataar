import type { mediaFiles } from '@/common/db/schema/index.js';

export interface Rules {
  /** Of this kind, in one organization. */
  most: number;
  /** Of them, at the same time in front of the worker. */
  checking: number;
  /** A place that no file was sent to is empty again after this. */
  unsentMs: number;
  notFound: string;
  tooMany: string;
  stillChecking: string;
  notReady: string;
}

export type MediaRow = typeof mediaFiles.$inferSelect;
