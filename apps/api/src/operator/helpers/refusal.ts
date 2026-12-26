import { HttpException } from '@nestjs/common';
import { DomainError } from '@/common/errors/domain-error.js';
import { onOneLine } from '@/common/mail/on-one-line.js';

/** On one line whatever an organizer's text in it says. Null: a fault that nobody foresaw. */
export const refusalOf = (error: unknown): string | null =>
  error instanceof HttpException || error instanceof DomainError
    ? onOneLine({ message: error.message }).message
    : null;
