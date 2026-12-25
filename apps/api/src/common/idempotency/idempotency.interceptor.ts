import { createHash } from 'node:crypto';
import {
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  HttpException,
  Injectable,
  type NestInterceptor,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyReply } from 'fastify';
import { type Observable, catchError, mergeMap, of } from 'rxjs';
import { IDEMPOTENCY_ERROR } from '@kataar/shared';
import { CLAIM_KIND } from '@/common/constants/idempotency.js';
import { PRINCIPAL_KIND } from '@/common/constants/principal.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import { IDEMPOTENCY_EXEMPT } from '@/common/idempotency/idempotency-exempt.decorator.js';
import { IdempotencyService } from '@/common/idempotency/idempotency.service.js';
import type { AuthedRequest, Principal } from '@/common/types/principal.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const MAX_KEY_LENGTH = 255;

/**
 * Stripe-style idempotency: a mutating request sent with an `Idempotency-Key` header runs at most once
 * per organization (per buyer, in the storefront). Retries with the same key and body get the stored response back (with
 * `Idempotent-Replayed: true`); the same key with a different body is rejected.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly store: IdempotencyService,
    private readonly reflector: Reflector,
  ) {}

  async intercept(ctx: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const reply = ctx.switchToHttp().getResponse<FastifyReply>();
    const rawKey = readKey(req);
    const isExempt = this.reflector.get<boolean | undefined>(IDEMPOTENCY_EXEMPT, ctx.getHandler());
    if (rawKey === undefined || isExempt || !req.principal || !MUTATING_METHODS.has(req.method)) {
      return next.handle();
    }
    if (rawKey.length === 0 || rawKey.length > MAX_KEY_LENGTH) {
      throw new BadRequestException(`Idempotency-Key must be 1 to ${MAX_KEY_LENGTH} characters`);
    }

    const { orgId } = req.principal;
    const key = scopedKey(req.principal, rawKey);
    const claim = await this.store.claim(orgId, key, hashRequest(req));
    switch (claim.kind) {
      case CLAIM_KIND.CLAIMED:
        return this.runAndStore(orgId, key, reply, next);
      case CLAIM_KIND.REPLAY:
        reply.status(claim.status).header('idempotent-replayed', 'true');
        return of(claim.body);
      case CLAIM_KIND.MISMATCH:
        throw new UnprocessableEntityException(
          'Idempotency-Key was already used with a different request',
        );
      case CLAIM_KIND.IN_PROGRESS:
        throw new ConflictError(
          IDEMPOTENCY_ERROR.IN_PROGRESS,
          'A request with this Idempotency-Key is still in progress',
        );
    }
  }

  private runAndStore(
    orgId: string,
    key: string,
    reply: FastifyReply,
    next: CallHandler,
  ): Observable<unknown> {
    return next.handle().pipe(
      mergeMap(async (body: unknown) => {
        await this.store.complete(orgId, key, reply.statusCode, body);
        return body;
      }),
      // Client errors are part of the outcome and are replayed; anything else releases the key so a retry runs again.
      catchError(async (err: unknown) => {
        if (err instanceof HttpException && err.getStatus() < 500) {
          await this.store.complete(orgId, key, err.getStatus(), err.getResponse());
        } else {
          await this.store.release(orgId, key);
        }
        throw err;
      }),
    );
  }
}

const readKey = (req: AuthedRequest): string | undefined => {
  const header = req.headers['idempotency-key'];
  return Array.isArray(header) ? header[0] : header;
};

const hashRequest = (req: AuthedRequest): string =>
  createHash('sha256')
    .update(JSON.stringify([req.method, req.url, req.body ?? null]))
    .digest('hex');

/** Buyers share their organizer's key space but not each other's keys, or one buyer could be sent another's response. */
const scopedKey = (principal: Principal, key: string): string => {
  switch (principal.kind) {
    case PRINCIPAL_KIND.BUYER:
      return `buyer:${principal.userId}:${key}`;
    case PRINCIPAL_KIND.USER:
    case PRINCIPAL_KIND.API_KEY:
      return key;
  }
};
