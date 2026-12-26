/**
 * A broken business rule. `code` is stable and machine-readable (e.g. `hold.too_many_tickets`);
 * the API answers these with 422.
 */
export class DomainError extends Error {
  constructor(
    readonly code: string,
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
  }

  /** Says which one of several it is about, when somebody asked for all of them at once. */
  addEventContext(which: string, details: Record<string, unknown>): void {
    this.message = `${which}: ${this.message}`;
    this.details = { ...this.details, ...details };
  }
}

/** The request is valid but clashes with the current state (seat already taken, event already published): 409. */
export class ConflictError extends DomainError {}

/** The request cannot be read as sent (an unsigned or tampered webhook): 400. */
export class BadRequestError extends DomainError {}

/** A service Kataar depends on (a payment provider) failed or refused: 502. Safe to retry. */
export class UpstreamError extends DomainError {}

/** Too many people ask at once, and the same request works a little later: 503. */
export class UnavailableError extends DomainError {}
