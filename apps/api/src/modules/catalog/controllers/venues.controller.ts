import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import type { Principal } from '../../../common/types/principal.js';
import { CurrentPrincipal } from '../../auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '../../auth/guards/principal.guard.js';
import { CreateVenueDto } from '../dto/create-venue.dto.js';
import { VenuesService } from '../services/venues.service.js';

@Controller('v1/venues')
@UseGuards(PrincipalGuard)
export class VenuesController {
  constructor(private readonly venues: VenuesService) {}

  @Post()
  create(@CurrentPrincipal() principal: Principal, @Body() body: CreateVenueDto) {
    return this.venues.create(principal, body);
  }

  @Get(':id')
  get(@CurrentPrincipal() principal: Principal, @Param('id', ParseUUIDPipe) id: string) {
    return this.venues.get(principal.orgId, id);
  }
}
