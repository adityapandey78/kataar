import { DomainError } from '@/common/errors/domain-error.js';

export type Outcome<T> = { ok: T } | { error: string };

/** Runs `fn` and reports either its result or the code of the DomainError it threw. */
export const outcomeOf = <T>(fn: () => T): Outcome<T> => {
  try {
    return { ok: fn() };
  } catch (err) {
    if (err instanceof DomainError) {
      return { error: err.code };
    }
    throw err;
  }
};

/** The code of the DomainError `fn` throws, so tests can assert on the rule that was broken. */
export const errorCode = (fn: () => unknown): string => {
  const outcome = outcomeOf(fn);
  return 'error' in outcome ? outcome.error : 'no-error';
};
