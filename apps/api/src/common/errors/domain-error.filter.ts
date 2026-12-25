import { type ArgumentsHost, Catch, type ExceptionFilter } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import {
  BadRequestError,
  ConflictError,
  DomainError,
  UnavailableError,
  UpstreamError,
} from '@/common/errors/domain-error.js';

/** Answers a domain error with its status (see `statusOf`) and its stable code. */
@Catch(DomainError)
export class DomainErrorFilter implements ExceptionFilter<DomainError> {
  catch(error: DomainError, host: ArgumentsHost): void {
    const { status, body } = domainErrorResponse(error);
    void host.switchToHttp().getResponse<FastifyReply>().status(status).send(body);
  }
}

export const domainErrorResponse = (error: DomainError) => {
  const status = statusOf(error);
  return {
    status,
    body: {
      statusCode: status,
      code: error.code,
      message: error.message,
      ...(error.details && { details: error.details }),
    },
  };
};

const statusOf = (error: DomainError): number => {
  if (error instanceof ConflictError) {
    return 409;
  }
  if (error instanceof BadRequestError) {
    return 400;
  }
  if (error instanceof UpstreamError) {
    return 502;
  }
  if (error instanceof UnavailableError) {
    return 503;
  }
  return 422;
};
