import { Controller, Delete, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import type { Principal } from '../../common/types/principal.js';
import { CurrentPrincipal } from '../auth/current-principal.decorator.js';
import { PrincipalGuard } from '../auth/principal.guard.js';
import { HoldsService } from './holds.service.js';

@Controller('v1/holds')
@UseGuards(PrincipalGuard)
export class HoldsController {
  constructor(private readonly holds: HoldsService) {}

  @Post(':id/confirm')
  @HttpCode(200)
  confirm(@CurrentPrincipal() principal: Principal, @Param('id', ParseUUIDPipe) id: string) {
    return this.holds.confirm(principal, id);
  }

  @Delete(':id')
  @HttpCode(204)
  release(@CurrentPrincipal() principal: Principal, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.holds.release(principal, id);
  }
}
