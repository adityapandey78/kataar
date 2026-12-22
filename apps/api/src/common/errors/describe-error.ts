/** An error as text for a log line. The Kafka client reports several failed tries as one AggregateError whose own message says little. */
export function describeError(error: unknown): string {
  if (error instanceof AggregateError) return [error.message, ...new Set(error.errors.map(describeError))].join('; ');
  return error instanceof Error ? error.message : String(error);
}
