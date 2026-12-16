import { createHash } from 'node:crypto';
import {
  BadRequestException,
  type CallHandler,
  ConflictException,
  type ExecutionContext,
  HttpException,
  Injectable,
  type NestInterceptor,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyReply } from 'fastify';
import { type Observable, catchError, mergeMap, of } from 'rxjs';
import type { AuthedRequest } from '../types/principal.js';
import { IDEMPOTENCY_EXEMPT } from './idempotency-exempt.decorator.js';
import { IdempotencyService } from './idempotency.service.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const MAX_KEY_LENGTH = 255;

/**
 * Stripe-style idempotency: a mutating request sent with an `Idempotency-Key` header runs at most once
 * per organization. Retries with the same key and body get the stored response back (with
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
    const rawKey = req.headers['idempotency-key'];
    const key = Array.isArray(rawKey) ? rawKey[0] : rawKey;
    const exempt = this.reflector.get<boolean | undefined>(IDEMPOTENCY_EXEMPT, ctx.getHandler());
    if (key === undefined || exempt || !req.principal || !MUTATING_METHODS.has(req.method)) return next.handle();
    if (key.length === 0 || key.length > MAX_KEY_LENGTH) {
      throw new BadRequestException(`Idempotency-Key must be 1 to ${MAX_KEY_LENGTH} characters`);
    }

    const orgId = req.principal.orgId;
    const requestHash = createHash('sha256')
      .update(JSON.stringify([req.method, req.url, req.body ?? null]))
      .digest('hex');

    const claim = await this.store.claim(orgId, key, requestHash);
    switch (claim.kind) {
      case 'replay':
        reply.status(claim.status).header('idempotent-replayed', 'true');
        return of(claim.body);
      case 'mismatch':
        throw new UnprocessableEntityException('Idempotency-Key was already used with a different request');
      case 'in_progress':
        throw new ConflictException('A request with this Idempotency-Key is still in progress');
      case 'claimed':
        break;
    }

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
