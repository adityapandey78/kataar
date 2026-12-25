import type { mediaFiles } from '@/common/db/schema/index.js';

export interface FileRules {
  /** Of this kind, in one organization. */
  maxFiles: number;
  /** Of them, at the same time in front of the worker. */
  maxChecking: number;
  /** A place that no file was sent to is empty again after this. */
  unsentMs: number;
  messages: { notFound: string; tooMany: string; stillChecking: string; notReady: string };
}

export type MediaRow = typeof mediaFiles.$inferSelect;
