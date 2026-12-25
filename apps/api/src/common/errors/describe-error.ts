import { DrizzleQueryError } from 'drizzle-orm';

/**
 * An error as text for a log line. The Kafka client reports several failed tries as one AggregateError whose own message says little.
 * A failed query says every value it was asked with, and some are secrets or say who somebody is: only why it failed is told.
 */
export const describeError = (error: unknown): string => {
  if (error instanceof DrizzleQueryError) {
    return error.cause ? describeError(error.cause) : 'A query failed';
  }
  if (error instanceof AggregateError) {
    return [error.message, ...new Set(error.errors.map(describeError))].join('; ');
  }
  return error instanceof Error ? error.message : String(error);
};
