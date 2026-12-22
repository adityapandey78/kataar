import { fromNodeHeaders } from 'better-auth/node';
import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { IdempotencyExempt } from '@/common/idempotency/idempotency-exempt.decorator.js';
import type { AuthedRequest, Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { CreateApiKeyDto } from '@/modules/auth/dto/create-api-key.dto.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { ApiKeysService } from '@/modules/auth/services/api-keys.service.js';

@Controller('v1/api-keys')
@UseGuards(PrincipalGuard)
export class ApiKeysController {
  constructor(private readonly apiKeys: ApiKeysService) {}

  @Post()
  @IdempotencyExempt()
  create(@CurrentPrincipal() principal: Principal, @Body() body: CreateApiKeyDto) {
    return this.apiKeys.create(principal, body.name);
  }

  @Get()
  async list(@CurrentPrincipal() principal: Principal) {
    return { data: await this.apiKeys.list(principal.orgId) };
  }

  @Delete(':id')
  @HttpCode(204)
  revoke(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthedRequest,
  ): Promise<void> {
    return this.apiKeys.revoke(principal, id, fromNodeHeaders(req.headers));
  }
}
