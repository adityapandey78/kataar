import { Module } from '@nestjs/common';
import { ChecksService } from '@/modules/trust/services/checks.service.js';
import { EventReportsService } from '@/modules/trust/services/event-reports.service.js';

@Module({
  providers: [ChecksService, EventReportsService],
  exports: [ChecksService, EventReportsService],
})
export class TrustModule {}
