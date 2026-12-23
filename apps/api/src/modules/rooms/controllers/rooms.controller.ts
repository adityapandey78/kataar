import { Controller, Header, Param, Post, UseGuards } from '@nestjs/common';
import type { RoomPass } from '@kataar/shared';
import { UuidPipe } from '@/common/http/uuid.pipe.js';
import { IdempotencyExempt } from '@/common/idempotency/idempotency-exempt.decorator.js';
import type { Buyer } from '@/common/types/principal.js';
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
