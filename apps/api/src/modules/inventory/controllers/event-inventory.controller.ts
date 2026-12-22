import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import type { Principal } from '../../../common/types/principal.js';
import { CurrentPrincipal } from '../../auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '../../auth/guards/principal.guard.js';
import { PlaceHoldDto } from '../dto/place-hold.dto.js';
import { HoldsService } from '../services/holds.service.js';
import { InventoryService } from '../services/inventory.service.js';

@Controller('v1/events/:eventId')
@UseGuards(PrincipalGuard)
export class EventInventoryController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly holds: HoldsService,
  ) {}

  @Get('availability')
  availability(@CurrentPrincipal() principal: Principal, @Param('eventId', ParseUUIDPipe) eventId: string) {
    return this.inventory.availability(principal.orgId, eventId);
  }

  @Get('seats')
  seats(
    @CurrentPrincipal() principal: Principal,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Query('sectionId', ParseUUIDPipe) sectionId: string,
  ) {
    return this.inventory.seats(principal.orgId, eventId, sectionId);
  }

  @Post('holds')
  placeHold(@CurrentPrincipal() principal: Principal, @Param('eventId', ParseUUIDPipe) eventId: string, @Body() body: PlaceHoldDto) {
    return this.holds.place(principal, eventId, body);
  }
}
