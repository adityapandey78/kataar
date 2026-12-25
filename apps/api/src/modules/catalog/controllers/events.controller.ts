import { Body, Controller, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { ChangeDescriptionDto, ChangeEndDto, ChangeEventDto, ChangeExploreDto, ChangeOpeningDto, ChangePosterDto, ChangeRulesDto, ChangeTypeDto, PublishEventDto } from '@/modules/catalog/dto/change-event.dto.js';
import { CreateEventDto } from '@/modules/catalog/dto/create-event.dto.js';
import { EventsService } from '@/modules/catalog/services/events.service.js';

@Controller('v1/events')
@UseGuards(PrincipalGuard)
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Post()
  create(@CurrentPrincipal() principal: Principal, @Body() body: CreateEventDto) {
    return this.events.create(principal, body);
  }

  @Get(':id')
  get(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string) {
    return this.events.get(principal.orgId, id);
  }

  @Put(':id')
  change(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string, @Body() body: ChangeEventDto) {
    return this.events.change(principal, id, body);
  }

  @Post(':id/publish')
  @HttpCode(200)
  publish(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string, @Body() body?: PublishEventDto) {
    return this.events.publish(principal, id, body?.version);
  }

  @Post(':id/close')
  @HttpCode(200)
  close(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string) {
    return this.events.setSales(principal, id, 'closed');
  }

  @Post(':id/reopen')
  @HttpCode(200)
  reopen(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string) {
    return this.events.setSales(principal, id, 'on_sale');
  }

  /** Until sales have opened. */
  @Put(':id/opening')
  changeOpening(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string, @Body() body: ChangeOpeningDto) {
    return this.events.changeOpening(principal, id, body);
  }

  /** Says when it ends, or that what the form has guessed is right. */
  @Put(':id/end')
  changeEnd(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string, @Body() body: ChangeEndDto) {
    return this.events.changeEnd(principal, id, body);
  }

  /** At any time, unlike the rest of an event: nobody bought a ticket at a wording. */
  @Put(':id/description')
  describe(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string, @Body() body: ChangeDescriptionDto) {
    return this.events.describe(principal, id, body.description);
  }

  @Put(':id/poster')
  changePoster(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string, @Body() body: ChangePosterDto) {
    return this.events.changePoster(principal, id, body.pictureId);
  }

  @Put(':id/explore')
  changeExplore(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string, @Body() body: ChangeExploreDto) {
    return this.events.changeExplore(principal, id, body.onExplore);
  }

  /** At any time too: it moves the event to another list and changes nothing that somebody bought. */
  @Put(':id/type')
  changeType(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string, @Body() body: ChangeTypeDto) {
    return this.events.changeType(principal, id, body);
  }

  /** Age, languages and terms. Also at any time: a mistake in them has to be put right before people stand at the gate. */
  @Put(':id/rules')
  changeRules(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) id: string, @Body() body: ChangeRulesDto) {
    return this.events.changeRules(principal, id, body);
  }
}
