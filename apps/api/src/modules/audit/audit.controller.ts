import { Controller, DefaultValuePipe, Get, ParseIntPipe, Query, UseGuards } from '@nestjs/common';
import type { Principal } from '../../common/types/principal.js';
import { CurrentPrincipal } from '../auth/current-principal.decorator.js';
import { PrincipalGuard } from '../auth/principal.guard.js';
import { AuditService } from './audit.service.js';

@Controller('v1/audit-events')
@UseGuards(PrincipalGuard)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
  ) {
    // ponytail: newest 200 events only, no cursor; add keyset pagination when the dashboard shows full history.
    const data = await this.audit.list(principal.orgId, Math.min(Math.max(limit, 1), 200));
    return { data };
  }
}
