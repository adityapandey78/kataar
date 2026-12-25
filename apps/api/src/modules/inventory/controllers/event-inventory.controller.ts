import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { PlaceHoldDto } from '@/modules/inventory/dto/place-hold.dto.js';
import { HoldsService } from '@/modules/inventory/services/holds.service.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';

@Controller('v1/events/:eventId')
@UseGuards(PrincipalGuard)
export class EventInventoryController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly holds: HoldsService,
  ) {}

  @Get('availability')
  availability(
    @CurrentPrincipal() principal: Principal,
    @Param('eventId', UuidPipe) eventId: string,
  ) {
    return this.inventory.loadAvailability(principal.orgId, eventId);
  }

  @Get('seats')
  seats(
    @CurrentPrincipal() principal: Principal,
    @Param('eventId', UuidPipe) eventId: string,
    @Query('sectionId', UuidPipe) sectionId: string,
  ) {
    return this.inventory.loadSeats(principal.orgId, eventId, sectionId);
  }

  @Post('holds')
  placeHold(
    @CurrentPrincipal() principal: Principal,
    @Param('eventId', UuidPipe) eventId: string,
    @Body() body: PlaceHoldDto,
  ) {
    return this.holds.place(principal, eventId, body);
  }
}
