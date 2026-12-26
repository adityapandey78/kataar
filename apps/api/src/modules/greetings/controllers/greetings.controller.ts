import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import { IdempotencyExempt } from '@/common/idempotency/idempotency-exempt.decorator.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { AskGreetingDto, ChangeGreetingDto } from '@/modules/greetings/dto/greeting.dto.js';
import { GreetingLinksService } from '@/modules/greetings/services/greeting-links.service.js';
import { GreetingsService } from '@/modules/greetings/services/greetings.service.js';
import { NewVideoDto } from '@/modules/media/dto/new-video.dto.js';

/** The organizer's side. */
@Controller('v1')
@UseGuards(PrincipalGuard)
export class GreetingsController {
  constructor(private readonly greetings: GreetingsService) {}

  @Get('events/:id/greetings')
  list(@CurrentPrincipal() principal: Principal, @Param('id', UuidPipe) eventId: string) {
    return this.greetings.list(principal, eventId);
  }

  @Post('events/:id/greetings')
  // The answer has the link, which is kept nowhere
  @IdempotencyExempt()
  ask(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) eventId: string,
    @Body() body: AskGreetingDto,
  ) {
    return this.greetings.ask(principal, eventId, body);
  }

  @Put('greetings/:id')
  change(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: ChangeGreetingDto,
  ) {
    return this.greetings.change(principal, id, body);
  }

  @Delete('greetings/:id')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<void> {
    return this.greetings.remove(principal, id);
  }
}

/** The performer's side: no account, only the link. */
@Controller('v1/greeting-links/:token')
export class GreetingLinksController {
  constructor(private readonly links: GreetingLinksService) {}

  @Get()
  open(@Param('token') token: string) {
    return this.links.open(token);
  }

  @Post('videos')
  expect(@Param('token') token: string, @Body() body: NewVideoDto, @Req() request: FastifyRequest) {
    return this.links.requestUpload(token, body, request.ip);
  }

  @Post('videos/:id/sent')
  @HttpCode(200)
  sent(@Param('token') token: string, @Param('id', UuidPipe) id: string) {
    return this.links.confirmSent(token, id);
  }
}
