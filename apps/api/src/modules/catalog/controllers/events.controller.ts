import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { ChangeEventDto, PublishEventDto } from '@/modules/catalog/dto/change-event.dto.js';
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
  get(@CurrentPrincipal() principal: Principal, @Param('id', ParseUUIDPipe) id: string) {
    return this.events.get(principal.orgId, id);
  }

  @Put(':id')
  change(@CurrentPrincipal() principal: Principal, @Param('id', ParseUUIDPipe) id: string, @Body() body: ChangeEventDto) {
    return this.events.change(principal, id, body);
  }

  @Post(':id/publish')
  @HttpCode(200)
  publish(@CurrentPrincipal() principal: Principal, @Param('id', ParseUUIDPipe) id: string, @Body() body?: PublishEventDto) {
    return this.events.publish(principal, id, body?.version);
  }
}
