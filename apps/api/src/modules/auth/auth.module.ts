import { Global, Inject, Module, type OnModuleInit } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { FastifyInstance } from 'fastify';
import type { Redis } from 'ioredis';
import { AuditService } from '@/common/audit/audit.service.js';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { DB, type Db } from '@/common/db/db.js';
import { MailService } from '@/common/mail/mail.service.js';
import { ENV, type Env } from '@/config/env.js';
import { ApiKeysController } from '@/modules/auth/controllers/api-keys.controller.js';
import { MeController } from '@/modules/auth/controllers/me.controller.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { SessionGuard } from '@/modules/auth/guards/session.guard.js';
import { sendWebResponse, toWebRequest } from '@/modules/auth/helpers/fastify-bridge.js';
import { ApiKeyVerifier } from '@/modules/auth/services/api-key-verifier.js';
import { ApiKeysService } from '@/modules/auth/services/api-keys.service.js';
import { AUTH, type Auth, createAuth, valkeyStorage } from '@/modules/auth/services/auth.js';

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
    SessionGuard,
    ApiKeyVerifier,
    ApiKeysService,
  ],
  exports: [AUTH, PrincipalGuard, SessionGuard, ApiKeyVerifier],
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
