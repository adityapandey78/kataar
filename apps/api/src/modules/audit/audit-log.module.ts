import { Module } from '@nestjs/common';
import { AuditController } from '@/modules/audit/controllers/audit.controller.js';
import { AuditLogService } from '@/modules/audit/services/audit-log.service.js';

@Module({ controllers: [AuditController], providers: [AuditLogService] })
export class AuditLogModule {}
