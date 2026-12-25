import { Global, Module } from '@nestjs/common';
import { AuditModule } from '@/common/audit/audit.module.js';
import { ValkeyModule } from '@/common/cache/valkey.module.js';
import { ClockModule } from '@/common/clock/clock.js';
import { DbModule } from '@/common/db/db.module.js';
import { IdempotencyModule } from '@/common/idempotency/idempotency.module.js';
import { MailModule } from '@/common/mail/mail.module.js';
import { StorageModule } from '@/common/storage/storage.module.js';
import { WorkflowRuntime } from '@/common/workflows/workflows.module.js';
import { ConfigModule } from '@/config/config.module.js';
import { AuthModule } from '@/modules/auth/auth.module.js';
import { CatalogModule } from '@/modules/catalog/catalog.module.js';
import { DiscoverModule } from '@/modules/discover/discover.module.js';
import { GreetingsModule } from '@/modules/greetings/greetings.module.js';
import { PaymentsModule } from '@/modules/payments/payments.module.js';
import { TrustModule } from '@/modules/trust/trust.module.js';
import { OperatorService } from '@/operator/services/operator.service.js';

/** The engine for workflows stays off: a command that runs for a second must not take over the payments of an API that has just died. */
@Global()
@Module({
  providers: [{ provide: WorkflowRuntime, useValue: { schedule: () => undefined } }],
  exports: [WorkflowRuntime],
})
class NoWorkflowsModule {}

@Module({
  imports: [
    ConfigModule,
    ClockModule,
    DbModule,
    ValkeyModule,
    MailModule,
    StorageModule,
    AuditModule,
    IdempotencyModule,
    NoWorkflowsModule,
    AuthModule,
    PaymentsModule,
    CatalogModule,
    GreetingsModule,
    DiscoverModule,
    TrustModule,
  ],
  providers: [OperatorService],
})
export class OperatorModule {}
