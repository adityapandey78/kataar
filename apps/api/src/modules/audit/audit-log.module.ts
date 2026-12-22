import { Module } from '@nestjs/common';
import { AuditController } from './controllers/audit.controller.js';

@Module({ controllers: [AuditController] })
export class AuditLogModule {}
