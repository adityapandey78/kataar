/**
 * A broken business rule. `code` is stable and machine-readable (e.g. `hold.too_many_tickets`);
 * the API answers these with 422.
 */
export class DomainError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** The request is valid but clashes with the current state (seat already taken, event already published): 409. */
export class ConflictError extends DomainError {}
