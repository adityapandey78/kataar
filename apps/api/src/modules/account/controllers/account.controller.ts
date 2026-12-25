import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import type { AccountView, MyTickets, Preferences } from '@kataar/shared';
import type { SignedIn } from '@/common/types/principal.js';
import { PreferencesDto } from '@/modules/account/dto/preferences.dto.js';
import { AccountService } from '@/modules/account/services/account.service.js';
import { MyTicketsService } from '@/modules/account/services/my-tickets.service.js';
import { CurrentSession } from '@/modules/auth/decorators/current-session.decorator.js';
import { SessionGuard } from '@/modules/auth/guards/session.guard.js';

@Controller('v1/account')
@UseGuards(SessionGuard)
export class AccountController {
  constructor(
    private readonly accounts: AccountService,
    private readonly myTickets: MyTicketsService,
  ) {}

  @Get()
  get(@CurrentSession() person: SignedIn): Promise<AccountView> {
    return this.accounts.view(person);
  }

  @Get('tickets')
  tickets(@CurrentSession() person: SignedIn): Promise<MyTickets> {
    return this.myTickets.list(person.userId);
  }

  @Put('preferences')
  savePreferences(
    @CurrentSession() person: SignedIn,
    @Body() body: PreferencesDto,
  ): Promise<Preferences> {
    return this.accounts.savePreferences(person.userId, body);
  }
}
