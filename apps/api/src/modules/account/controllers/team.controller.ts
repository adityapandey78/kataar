import { Controller, Get, UseGuards } from '@nestjs/common';
import type { TeamView } from '@kataar/shared';
import type { Principal } from '@/common/types/principal.js';
import { TeamService } from '@/modules/account/services/team.service.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';

@Controller('v1/team')
@UseGuards(PrincipalGuard)
export class TeamController {
  constructor(private readonly team: TeamService) {}

  @Get()
  get(@CurrentPrincipal() principal: Principal): Promise<TeamView> {
    return this.team.view(principal);
  }
}
