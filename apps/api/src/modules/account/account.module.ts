import { Module } from '@nestjs/common';
import { AccountController } from '@/modules/account/controllers/account.controller.js';
import { TeamController } from '@/modules/account/controllers/team.controller.js';
import { AccountService } from '@/modules/account/services/account.service.js';
import { MyTicketsService } from '@/modules/account/services/my-tickets.service.js';
import { TeamService } from '@/modules/account/services/team.service.js';
import { TicketsModule } from '@/modules/tickets/tickets.module.js';

/** What the app shows about a person, their tickets in every store, and their team. Changing person and team goes through the auth library's routes. */
@Module({ imports: [TicketsModule], controllers: [AccountController, TeamController], providers: [AccountService, MyTicketsService, TeamService] })
export class AccountModule {}
