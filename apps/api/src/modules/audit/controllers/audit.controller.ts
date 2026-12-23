import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import type { AuditLog } from '@kataar/shared';
import type { Principal } from '@/common/types/principal.js';
import { AuditQueryDto } from '@/modules/audit/dto/audit-query.dto.js';
import { AuditLogService } from '@/modules/audit/services/audit-log.service.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';

@Controller('v1/audit-events')
@UseGuards(PrincipalGuard)
export class AuditController {
  constructor(private readonly log: AuditLogService) {}

  @Get()
  list(@CurrentPrincipal() principal: Principal, @Query() query: AuditQueryDto): Promise<AuditLog> {
    return this.log.list(principal, query);
  }
}
