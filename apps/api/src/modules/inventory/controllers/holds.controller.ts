import { Controller, Delete, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { BookingsService } from '@/modules/inventory/services/bookings.service.js';
import { HoldsService } from '@/modules/inventory/services/holds.service.js';

@Controller('v1/holds')
@UseGuards(PrincipalGuard)
export class HoldsController {
  constructor(
    private readonly holds: HoldsService,
    private readonly bookings: BookingsService,
  ) {}

  @Post(':id/confirm')
  @HttpCode(200)
  confirm(@CurrentPrincipal() principal: Principal, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.confirm(principal, id);
  }

  @Delete(':id')
  @HttpCode(204)
  release(@CurrentPrincipal() principal: Principal, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.holds.release(principal, id);
  }
}
