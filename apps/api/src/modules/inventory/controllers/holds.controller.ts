import { Body, Controller, Delete, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { ConfirmHoldDto } from '@/modules/inventory/dto/confirm-hold.dto.js';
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
  confirm(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body?: ConfirmHoldDto,
  ) {
    return this.bookings.confirm(principal, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  release(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<void> {
    return this.holds.release(principal, id);
  }
}

/** An order is a hold that was sold, and has its id. `modules/sales` lists them. */
@Controller('v1/orders')
@UseGuards(PrincipalGuard)
export class SoldHoldsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post(':id/cancel')
  @HttpCode(204)
  cancel(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<void> {
    return this.bookings.cancelPaidOutside(principal, id);
  }
}
