import { Controller, Delete, Get, Headers, HttpCode, Param, Put, UseGuards } from '@nestjs/common';
import { CHECK_HEADER, type WishedEvents, type Wishes } from '@kataar/shared';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import type { SignedIn } from '@/common/types/principal.js';
import { CurrentSession } from '@/modules/auth/decorators/current-session.decorator.js';
import { SessionGuard } from '@/modules/auth/guards/session.guard.js';
import { SavedEventsService } from '@/modules/wishes/services/saved-events.service.js';
import { TicketWaitsService } from '@/modules/wishes/services/ticket-waits.service.js';
import { WishesService } from '@/modules/wishes/services/wishes.service.js';

/** Theirs alone: no route of an organizer leads here. */
@Controller('v1/account')
@UseGuards(SessionGuard)
export class WishesController {
  constructor(
    private readonly wishes: WishesService,
    private readonly savedEvents: SavedEventsService,
    private readonly ticketWaits: TicketWaitsService,
  ) {}

  @Get('wishes')
  mine(@CurrentSession() { userId }: SignedIn): Promise<Wishes> {
    return this.wishes.list(userId);
  }

  @Get('wishes/events')
  events(@CurrentSession() { userId }: SignedIn): Promise<WishedEvents> {
    return this.wishes.listEvents(userId);
  }

  @Put('saved/:eventId')
  @HttpCode(204)
  save(
    @CurrentSession() { userId }: SignedIn,
    @Param('eventId', UuidPipe) eventId: string,
  ): Promise<void> {
    return this.savedEvents.save(userId, eventId);
  }

  @Delete('saved/:eventId')
  @HttpCode(204)
  takeOff(
    @CurrentSession() { userId }: SignedIn,
    @Param('eventId', UuidPipe) eventId: string,
  ): Promise<void> {
    return this.savedEvents.remove(userId, eventId);
  }

  @Put('waits/:eventId')
  @HttpCode(204)
  wait(
    @CurrentSession() { userId }: SignedIn,
    @Param('eventId', UuidPipe) eventId: string,
    @Headers(CHECK_HEADER) check?: string,
  ): Promise<void> {
    return this.ticketWaits.wait(userId, eventId, check);
  }

  @Delete('waits/:eventId')
  @HttpCode(204)
  stop(
    @CurrentSession() { userId }: SignedIn,
    @Param('eventId', UuidPipe) eventId: string,
  ): Promise<void> {
    return this.ticketWaits.stop(userId, eventId);
  }
}
