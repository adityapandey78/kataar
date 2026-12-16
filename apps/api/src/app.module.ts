import { Module } from '@nestjs/common';
import { ValkeyModule } from './common/cache/valkey.module.js';
import { DbModule } from './common/db/db.module.js';
import { IdempotencyModule } from './common/idempotency/idempotency.module.js';
import { MailModule } from './common/mail/mail.module.js';
import { ConfigModule } from './config/config.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { HealthModule } from './modules/health/health.module.js';

@Module({
  imports: [
    ConfigModule,
    DbModule,
    ValkeyModule,
    MailModule,
    AuditModule,
    AuthModule,
    IdempotencyModule,
    HealthModule,
  ],
})
export class AppModule {}
