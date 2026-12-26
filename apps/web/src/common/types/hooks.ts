import type { ComponentProps } from 'react';
import type { useBotCheck } from '@/common/hooks/use-bot-check';
import type { Account, ActiveOrganization, Progress } from '@/common/types/services';
import type { Viewer } from '@/common/types/viewer';

export interface SignedInAccount {
  account: Account;
  active: ActiveOrganization;
  reload(): Promise<void>;
}

/** What belongs to a buyer has `{ person }` first in its key; inside the dashboard the hooks put that there. */
export interface QueryDefinition<T> {
  key: readonly unknown[];
  fetch(): Promise<T>;
  fetchOnce?: boolean;
}

/** Milliseconds, or false for not now. */
type RefetchInterval<T> = number | false | ((data: T | undefined) => number | false);

export interface QueryOptions<T> {
  refetchInterval?: RefetchInterval<T>;
  refetchInBackground?: boolean;
  keepPrevious?: boolean;
  /** Never out of memory. For whatever copies the answer into a form: it would save the old values over newer ones. */
  skipCache?: boolean;
}

export interface QueryResult<T> {
  data: T | undefined;
  error: string | null;
  isPreviousData: boolean;
  readonly isFetching: boolean;
  /** Never throws. */
  reload(): Promise<void>;
}

export interface UseApiQuery {
  <T>(question: QueryDefinition<T>, options?: QueryOptions<T>): QueryResult<T>;
  <T>(question: QueryDefinition<T> | null, options?: QueryOptions<T>): QueryResult<T | null>;
}

export interface UseActionOptions<Answer> {
  navigate?(answer: Answer): unknown;
  /** The main one needs no name. */
  buttonName?: string;
}

export type TextControl = HTMLInputElement | HTMLTextAreaElement;

export type RunWithBotCheck = ReturnType<typeof useBotCheck>['runWithCheck'];

export interface About {
  id: string;
  name: string;
}

export interface SignedIn {
  /** Null while finding out, when that failed, and on the way to the sign-in page. */
  viewer: Viewer;
  error: string | null;
  refresh(): Promise<void>;
}

export interface ListQueryDefinition<Page> extends Pick<QueryDefinition<Page>, 'key'> {
  fetch(cursor: string | null): Promise<Page>;
}

export interface UseListOptions<Page> {
  /** As in `useApiQuery`, but only while no more than the first page is open: rows that someone is reading further down must not move. */
  refetchInterval?: RefetchInterval<Page>;
  /** It is not asked for again. */
  firstPage?: Page;
}

export interface NextPage {
  exists: boolean;
  busy: boolean;
  error: string | null;
  load(): void;
}

export interface FileUpload {
  progress: Progress | null;
  error: string | null;
  send(file: File): Promise<void>;
  stop(): void;
}

export interface FileUploader<Result> {
  findProblem(file: File): string | null | Promise<string | null>;
  send(file: File, signal: AbortSignal, onProgress: (progress: Progress) => void): Promise<Result>;
}

/** In pixels, and by the browser's clock. */
export interface Swipe {
  startX: number;
  startY: number;
  startedAt: number;
  offsetX: number;
  offsetY: number;
  isMoving: boolean;
}

export type VideoEvents = Pick<
  ComponentProps<'video'>,
  'onPlay' | 'onPlaying' | 'onWaiting' | 'onPause' | 'onTimeUpdate' | 'onError'
>;
