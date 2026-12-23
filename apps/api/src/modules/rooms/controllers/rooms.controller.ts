import { Controller, Get, Header, Param, Post, UseGuards } from '@nestjs/common';
import type { RoomFigures, RoomPass } from '@kataar/shared';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import { IdempotencyExempt } from '@/common/idempotency/idempotency-exempt.decorator.js';
import type { Buyer, Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';
import { BuyerGuard, CurrentBuyer } from '@/modules/store/guards/buyer.guard.js';

@Controller('v1/store/:store/events/:eventId')
@UseGuards(BuyerGuard)
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  /** What a signed-in buyer shows the gate to join the event's waiting room. */
  @Post('room-pass')
  @IdempotencyExempt()
  @Header('cache-control', 'no-store')
  pass(@CurrentBuyer() buyer: Buyer, @Param('eventId', UuidPipe) eventId: string): Promise<RoomPass> {
    return this.rooms.pass(buyer, eventId);
  }
}

@Controller('v1/events/:eventId/room')
@UseGuards(PrincipalGuard)
export class EventRoomController {
  constructor(private readonly rooms: RoomsService) {}

  @Get()
  figures(@CurrentPrincipal() principal: Principal, @Param('eventId', UuidPipe) eventId: string): Promise<RoomFigures> {
    return this.rooms.figures(principal.orgId, eventId);
  }
}
