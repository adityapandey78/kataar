import type { useCheck } from '@/common/hooks/use-check';
import type { Account, ActiveOrganization, Progress } from '@/common/types/services';
import type { Viewer } from '@/common/types/viewer';

export interface SignedInAccount {
  account: Account;
  active: ActiveOrganization;
  /** After changing something the account answer contains. */
  reload(): Promise<void>;
}

/**
 * Something a page asks the API for. It stands in a `services` file, its key beside its request, so that two pages that ask the same
 * share one answer. What belongs to a buyer has `{ person }` first in its key; inside the dashboard the hooks put that there.
 */
export interface Question<T> {
  key: readonly unknown[];
  ask(): Promise<T>;
  /** Asked once, and again only by `reload`: nothing but the person changes it. */
  once?: boolean;
}

/** Milliseconds, or false for not now. It may depend on what was answered last. */
export type Rhythm<T> = number | false | ((data: T | undefined) => number | false);

export interface Options<T> {
  /** Asks again in this rhythm while someone is looking, and at once when they come back to the tab. */
  every?: Rhythm<T>;
  /** In that rhythm also while nobody looks, for what has to be in hand when the connection is lost. */
  unseen?: boolean;
  /** Under another question the last answer stays until the new one is there, and is `outdated`. */
  keep?: boolean;
  /** Never out of memory. For whatever copies the answer into a form: it would save the old values over newer ones. */
  fresh?: boolean;
}

export interface Answer<T> {
  /** Undefined until there is one. */
  data: T | undefined;
  /** Stays until an answer comes. The data from before is still there. */
  error: string | null;
  /** The data answers the question before this one. */
  outdated: boolean;
  /** Being asked right now, so what comes out of memory may be wrong. */
  readonly asking: boolean;
  /** Asks again, after changing something. What is on screen stays until the answer is there. Never throws. */
  reload(): Promise<void>;
}

export interface UseAnswer {
  <T>(question: Question<T>, options?: Options<T>): Answer<T>;
  <T>(question: Question<T> | null, options?: Options<T>): Answer<T | null>;
}

export interface UseActionOptions<Answer> {
  /** Goes to the next page once it worked. The button stays busy until that page is there. */
  leave?(answer: Answer): unknown;
  /** Which button was pressed, where one action serves several. The main one needs no name. */
  button?: string;
}

export type Control = HTMLInputElement | HTMLTextAreaElement;

/** Sends a request, and once more with a solved check when the API asks for one. */
export type Passing = ReturnType<typeof useCheck>['passing'];

export interface About {
  id: string;
  name: string;
}

export interface SignedIn {
  /** Null while finding out, when that failed, and on the way to the sign-in page. */
  viewer: Viewer;
  error: string | null;
  /** Asks again who it is. */
  refresh(): Promise<void>;
}

/** A list the API sends in pages. */
export interface ListQuestion<Page> extends Pick<Question<Page>, 'key'> {
  ask(cursor: string | null): Promise<Page>;
}

export interface UseListOptions<Page> {
  /** As in `useAnswer`, but only while no more than the first page is open: rows that someone is reading further down must not move. */
  every?: Rhythm<Page>;
  /** The first page as the server drew it. It is not asked for again. */
  first?: Page;
}

/** What `LongList` needs at the end of the rows. */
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

export interface Way<Result> {
  /** What can be said against a file before it is sent. At once, if it can be. */
  problemOf(file: File): string | null | Promise<string | null>;
  send(file: File, signal: AbortSignal, onProgress: (progress: Progress) => void): Promise<Result>;
}
