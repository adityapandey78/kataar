import { type ArgumentsHost, Catch, type ExceptionFilter } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { ConflictError, DomainError } from './domain-error.js';

/** Answers a broken business rule with 422, or 409 when it clashes with current state, plus its stable code. */
@Catch(DomainError)
export class DomainErrorFilter implements ExceptionFilter<DomainError> {
  catch(error: DomainError, host: ArgumentsHost): void {
    const { status, body } = domainErrorResponse(error);
    void host.switchToHttp().getResponse<FastifyReply>().status(status).send(body);
  }
}

export function domainErrorResponse(error: DomainError) {
  const status = error instanceof ConflictError ? 409 : 422;
  return {
    status,
    body: { statusCode: status, code: error.code, message: error.message, ...(error.details && { details: error.details }) },
  };
}
