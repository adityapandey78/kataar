import { Global, Inject, Module, type OnModuleInit } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { FastifyInstance } from 'fastify';
import type { Redis } from 'ioredis';
import { ACCOUNT_ERROR } from '@kataar/shared';
import { AuditService } from '@/common/audit/audit.service.js';
import { isConnected, VALKEY } from '@/common/cache/valkey.module.js';
import { CLOCK } from '@/common/clock/clock.js';
import { MAIL_KIND } from '@/common/constants/mails.js';
import { DB } from '@/common/db/db.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { UnavailableError } from '@/common/errors/domain-error.js';
import { domainErrorResponse } from '@/common/errors/domain-error.filter.js';
import { MailService } from '@/common/mail/mail.service.js';
import { queueMail } from '@/common/mail/queue-mail.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db } from '@/common/types/db.js';
import { ENV, type Env } from '@/config/env.js';
import { ApiKeysController } from '@/modules/auth/controllers/api-keys.controller.js';
import { MeController } from '@/modules/auth/controllers/me.controller.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { SessionGuard } from '@/modules/auth/guards/session.guard.js';
import { sendWebResponse, toWebRequest } from '@/modules/auth/helpers/fastify-bridge.js';
import { GET_SESSION_PATH } from '@/modules/auth/helpers/open-routes.js';
import { ApiKeyVerifier } from '@/modules/auth/services/api-key-verifier.js';
import { ApiKeysService } from '@/modules/auth/services/api-keys.service.js';
import { AUTH, type Auth, createAuth, createValkeyStorage } from '@/modules/auth/services/auth.js';

@Global()
@Module({
  controllers: [MeController, ApiKeysController],
  providers: [
    {
      provide: AUTH,
      inject: [ENV, DB, VALKEY, MailService, AuditService, TenantDb, CLOCK],
      useFactory: (
        env: Env,
        db: Db,
        valkey: Redis,
        mail: MailService,
        audit: AuditService,
        tenantDb: TenantDb,
        clock: Clock,
      ) =>
        createAuth({
          env,
          db,
          storage: createValkeyStorage(valkey),
          sendMail: (message) => mail.send(message),
          recordAudit: (orgId, event) => audit.recordForOrg(orgId, event),
          onRenamed: (orgId) =>
            tenantDb.withTenant(orgId, (tx) =>
              queueMail(tx, clock.now(), { kind: MAIL_KIND.KATAAR_STORE_CHANGED, orgId }),
            ),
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
    @Inject(VALKEY) private readonly valkey: Redis,
    private readonly adapterHost: HttpAdapterHost,
  ) {}

  onModuleInit(): void {
    const { httpAdapter } = this.adapterHost;
    // The operator's commands run without a server
    if (!httpAdapter) {
      return;
    }
    const fastify = httpAdapter.getInstance<FastifyInstance>();
    fastify.route({
      method: ['GET', 'POST'],
      url: '/v1/auth/*',
      handler: async (req, reply) => {
        const path = `/${(req.params as { '*': string })['*']}`;
        if (path !== GET_SESSION_PATH && !isConnected(this.valkey)) {
          const { status, body } = domainErrorResponse(authUnavailable());
          return reply.code(status).send(body);
        }
        return sendWebResponse(reply, await this.auth.handler(toWebRequest(req, this.env.API_URL)));
      },
    });
  }
}

/**
 * Codes and limits are only in Valkey. And a session that ends or changes while its copy there cannot be reached would be
 * back as it was once Valkey is, so nobody is told that they signed out.
 */
const authUnavailable = () =>
  new UnavailableError(
    ACCOUNT_ERROR.UNAVAILABLE,
    'This does not work right now, and nothing was changed. Wait a minute, then try again.',
  );
