import type { ShelfMiss } from '@kataar/shared';
import type { EventInventoryController } from '@/modules/inventory/controllers/event-inventory.controller.js';
import type { HoldsController } from '@/modules/inventory/controllers/holds.controller.js';

/**
 * A JSON schema that knows the TypeScript type it stands for. The types are compared exactly, so an answer or a request
 * that changes without its description fails the typecheck.
 */
export interface Schema<T> {
  json: Record<string, unknown>;
  /** Only for the compiler. A function of T both ways, so neither a wider nor a narrower type fits. */
  readonly type?: (value: T) => T;
}

export interface Optional<T> extends Schema<T> {
  isOptional: true;
}

/** A field that may be left out in TypeScript must be described as such. One with a default may be. */
export type FieldOf<V> = undefined extends V
  ? Optional<Exclude<V, undefined>>
  : Schema<V> | Optional<V>;

export type FieldsOf<T> = { [K in keyof T]-?: FieldOf<T[K]> };

export type Answer<C, K extends keyof C> = C[K] extends (...args: never[]) => infer R
  ? Awaited<R>
  : never;

export type Miss<W extends ShelfMiss['why']> = Extract<ShelfMiss, { why: W }>;

export type Seats = Answer<EventInventoryController, 'seats'>;

export type Hold = Answer<EventInventoryController, 'placeHold'>;

export type Booking = Answer<HoldsController, 'confirm'>;

export interface Described {
  /** The class the request is checked with, and what it says. */
  dto: abstract new (...args: never[]) => object;
  schema: Schema<never>;
}

export interface About<T> {
  /** `group.method`, as in the SDK. */
  name: `${string}.${string}`;
  summary: string;
  description?: string;
  /** Ids in the query that a pipe checks instead of a class. */
  queryIds?: string[];
  query?: Omit<Described, 'schema'> & { schema: { json: Record<string, unknown> } };
  body?: Omit<Described, 'schema'> & { schema: { json: Record<string, unknown> } };
  /** The request may come without a body at all. */
  bodyIsOptional?: true;
  /** Statuses besides the usual one, with the same answer. */
  alsoStatus?: number;
  answer: Schema<T>;
}

export interface Route extends Omit<About<never>, 'answer'> {
  controller: abstract new (...args: never[]) => object;
  handler: string;
  answer: { json: Record<string, unknown> };
}

export type Controller = Route['controller'];

export interface ObjectJson {
  properties: Record<string, Record<string, unknown>>;
  required: string[];
}
