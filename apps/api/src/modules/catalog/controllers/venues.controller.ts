import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import type { VenueDetails, VenueList } from '@kataar/shared';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { ChangeMapDto } from '@/modules/catalog/dto/change-map.dto.js';
import { ChangePlaceDto } from '@/modules/catalog/dto/change-place.dto.js';
import { CreateVenueDto } from '@/modules/catalog/dto/create-venue.dto.js';
import { VenuesService } from '@/modules/catalog/services/venues.service.js';

@Controller('v1/venues')
@UseGuards(PrincipalGuard)
export class VenuesController {
  constructor(private readonly venues: VenuesService) {}

  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Body() body: CreateVenueDto,
  ): Promise<VenueDetails> {
    return this.venues.create(principal, body);
  }

  @Get()
  list(@CurrentPrincipal() principal: Principal): Promise<VenueList> {
    return this.venues.list(principal.orgId);
  }

  @Get(':id')
  get(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<VenueDetails> {
    return this.venues.get(principal.orgId, id);
  }

  @Put(':id/map')
  changeMap(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: ChangeMapDto,
  ): Promise<VenueDetails> {
    return this.venues.changeMap(principal, id, body);
  }

  /** The address, the point on the map and the gates. */
  @Put(':id/place')
  changePlace(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: ChangePlaceDto,
  ): Promise<VenueDetails> {
    return this.venues.changePlace(principal, id, body);
  }
}
