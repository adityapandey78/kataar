import { HttpException } from '@nestjs/common';
import { DomainError } from '@/common/errors/domain-error.js';
import { plain } from '@/common/mail/plain.js';

/** What to print when a command was refused, on one line whatever an organizer's text in it says. Null: a fault that nobody foresaw. */
export const refusalOf = (error: unknown): string | null =>
  error instanceof HttpException || error instanceof DomainError
    ? plain({ message: error.message }).message
    : null;
