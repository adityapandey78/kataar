import { Module } from '@nestjs/common';
import { AuditController } from '@/modules/audit/controllers/audit.controller.js';

@Module({ controllers: [AuditController] })
export class AuditLogModule {}
