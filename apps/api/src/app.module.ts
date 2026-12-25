import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AuditModule } from '@/common/audit/audit.module.js';
import { ValkeyModule } from '@/common/cache/valkey.module.js';
import { ClockModule } from '@/common/clock/clock.js';
import { DbModule } from '@/common/db/db.module.js';
import { DomainErrorFilter } from '@/common/errors/domain-error.filter.js';
import { FailedQueryFilter } from '@/common/errors/failed-query.filter.js';
import { IdempotencyModule } from '@/common/idempotency/idempotency.module.js';
import { MailModule } from '@/common/mail/mail.module.js';
import { StorageModule } from '@/common/storage/storage.module.js';
import { WorkflowsModule } from '@/common/workflows/workflows.module.js';
import { ConfigModule } from '@/config/config.module.js';
import { AccountModule } from '@/modules/account/account.module.js';
import { AuditLogModule } from '@/modules/audit/audit-log.module.js';
import { AuthModule } from '@/modules/auth/auth.module.js';
import { CatalogModule } from '@/modules/catalog/catalog.module.js';
import { CheckoutModule } from '@/modules/checkout/checkout.module.js';
import { DiscoverModule } from '@/modules/discover/discover.module.js';
import { GreetingsModule } from '@/modules/greetings/greetings.module.js';
import { HealthModule } from '@/modules/health/health.module.js';
import { MediaModule } from '@/modules/media/media.module.js';
import { PaymentsModule } from '@/modules/payments/payments.module.js';
import { PayoutsModule } from '@/modules/payouts/payouts.module.js';
import { RealtimeModule } from '@/modules/realtime/realtime.module.js';
import { RoomsModule } from '@/modules/rooms/rooms.module.js';
import { SalesModule } from '@/modules/sales/sales.module.js';
import { StoreModule } from '@/modules/store/store.module.js';
import { WebhooksModule } from '@/modules/webhooks/webhooks.module.js';
import { WishesModule } from '@/modules/wishes/wishes.module.js';
import { OpenApiController } from '@/openapi/openapi.controller.js';

@Module({
  controllers: [OpenApiController],
  imports: [
    ConfigModule,
    ClockModule,
    DbModule,
    ValkeyModule,
    MailModule,
    StorageModule,
    AuditModule,
    AuthModule,
    AccountModule,
    AuditLogModule,
    IdempotencyModule,
    HealthModule,
    MediaModule,
    CatalogModule,
    GreetingsModule,
    PaymentsModule,
    CheckoutModule,
    PayoutsModule,
    SalesModule,
    StoreModule,
    DiscoverModule,
    RealtimeModule,
    RoomsModule,
    WebhooksModule,
    WishesModule,
    WorkflowsModule,
  ],
  providers: [DomainErrorFilter, FailedQueryFilter].map((useClass) => ({
    provide: APP_FILTER,
    useClass,
  })),
})
export class AppModule {}
