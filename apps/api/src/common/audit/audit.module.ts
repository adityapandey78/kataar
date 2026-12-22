import { Global, Module } from '@nestjs/common';
import { AuditService } from '@/common/audit/audit.service.js';

/** Writing the audit log, for every module. Reading it over HTTP is modules/audit. */
@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
