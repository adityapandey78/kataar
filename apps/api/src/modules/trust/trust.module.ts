import { Module } from '@nestjs/common';
import { ChecksService } from '@/modules/trust/services/checks.service.js';
import { ReportsService } from '@/modules/trust/services/reports.service.js';

@Module({ providers: [ChecksService, ReportsService], exports: [ChecksService, ReportsService] })
export class TrustModule {}
