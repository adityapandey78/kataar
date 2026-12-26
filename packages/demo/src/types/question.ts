import type { Side } from '../constants/demo.ts';
import type { Visit } from './visit.ts';

export interface Question {
  now: Date;
  /** Of the address: `id` in `/v1/orders/:id`. */
  params: Readonly<Record<string, string>>;
  query: URLSearchParams;
  /** Null when nothing was sent. Nobody has checked what is in it. */
  body: unknown;
  /** Null: they look around without having come in. */
  side: Side | null;
  /** An answer that changes something puts a new one here, and it goes back to the browser. */
  visit: Visit;
}

/** What it gives is sent as JSON. A `Response` is sent as it is, and nothing at all is a 204. */
export type Answer = (question: Question) => unknown;
