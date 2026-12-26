import { type ArgumentsHost, Catch } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { DrizzleQueryError } from 'drizzle-orm';
import { describeError } from '@/common/errors/describe-error.js';

/** Answers 500 as Nest does, and logs why the query failed instead of the query with all its values (`describeError`). */
@Catch(DrizzleQueryError)
export class FailedQueryFilter extends BaseExceptionFilter<DrizzleQueryError> {
  override catch(error: DrizzleQueryError, host: ArgumentsHost): void {
    // The stack begins with the message, so the error itself cannot be logged. Where it was asked is still in ours
    const safeError = new Error(`A query failed: ${describeError(error)}`);
    safeError.stack = `${safeError.name}: ${safeError.message}\n${
      error.stack
        ?.split('\n')
        .filter((line) => /^\s+at /.test(line))
        .join('\n') ?? ''
    }`;
    super.catch(safeError as DrizzleQueryError, host);
  }
}
