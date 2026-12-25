import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import type { OrganizerProfile } from '@kataar/shared';
import type { Principal } from '@/common/types/principal.js';
import { OrganizerProfileDto } from '@/modules/account/dto/organizer-profile.dto.js';
import { OrganizerProfileService } from '@/modules/account/services/organizer-profile.service.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';

@Controller('v1/organizer-profile')
@UseGuards(PrincipalGuard)
export class OrganizerProfileController {
  constructor(private readonly profiles: OrganizerProfileService) {}

  @Get()
  get(@CurrentPrincipal() principal: Principal): Promise<{ profile: OrganizerProfile | null }> {
    return this.profiles.get(principal.orgId);
  }

  @Put()
  save(
    @CurrentPrincipal() principal: Principal,
    @Body() body: OrganizerProfileDto,
  ): Promise<{ profile: OrganizerProfile }> {
    return this.profiles.save(principal, body);
  }
}
