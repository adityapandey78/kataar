import { Controller, DefaultValuePipe, Get, ParseIntPipe, Query, UseGuards } from '@nestjs/common';
import { AuditService } from '@/common/audit/audit.service.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';

@Controller('v1/audit-events')
@UseGuards(PrincipalGuard)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
  ) {
    assertCan(principal, 'audit.read');
    // ponytail: newest 200 events only, no cursor; add keyset pagination when the dashboard shows full history.
    const data = await this.audit.list(principal.orgId, Math.min(Math.max(limit, 1), 200));
    return { data };
  }
}
