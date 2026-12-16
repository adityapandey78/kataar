import { Global, Inject, Module, type OnModuleInit } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { FastifyInstance } from 'fastify';
import type { Redis } from 'ioredis';
import { VALKEY } from '../../common/cache/valkey.module.js';
import { DB, type Db } from '../../common/db/db.js';
import { MailService } from '../../common/mail/mail.service.js';
import { ENV, type Env } from '../../config/env.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiKeyVerifier } from './api-key-verifier.js';
import { ApiKeysController } from './api-keys.controller.js';
import { ApiKeysService } from './api-keys.service.js';
import { AUTH, type Auth, createAuth, valkeyStorage } from './auth.js';
import { sendWebResponse, toWebRequest } from './fastify-bridge.js';
import { MeController } from './me.controller.js';
import { PrincipalGuard } from './principal.guard.js';

@Global()
@Module({
  controllers: [MeController, ApiKeysController],
  providers: [
    {
      provide: AUTH,
      inject: [ENV, DB, VALKEY, MailService, AuditService],
      useFactory: (env: Env, db: Db, valkey: Redis, mail: MailService, audit: AuditService) =>
        createAuth({
          env,
          db,
          storage: valkeyStorage(valkey),
          sendMail: (message) => mail.send(message),
          audit: (orgId, event) => audit.recordForOrg(orgId, event),
        }),
    },
    PrincipalGuard,
    ApiKeyVerifier,
    ApiKeysService,
  ],
  exports: [AUTH, PrincipalGuard, ApiKeyVerifier],
})
export class AuthModule implements OnModuleInit {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(ENV) private readonly env: Env,
    private readonly adapterHost: HttpAdapterHost,
  ) {}

  /** Mounts the auth library's own routes (sign-up, sign-in, organizations) under /v1/auth. */
  onModuleInit(): void {
    const fastify = this.adapterHost.httpAdapter.getInstance<FastifyInstance>();
    fastify.route({
      method: ['GET', 'POST'],
      url: '/v1/auth/*',
      handler: async (req, reply) => sendWebResponse(reply, await this.auth.handler(toWebRequest(req, this.env.API_URL))),
    });
  }
}
