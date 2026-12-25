import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { StopWaitingDto } from '@/modules/wishes/dto/stop-waiting.dto.js';
import { TicketWaitsService } from '@/modules/wishes/services/ticket-waits.service.js';

/** For the link in our mail, which is read where nobody is signed in. */
@Controller('v1/account/waits/stop')
export class StopWaitingController {
  constructor(private readonly ticketWaits: TicketWaitsService) {}

  @Post()
  @HttpCode(204)
  stop(@Body() { code }: StopWaitingDto): Promise<void> {
    return this.ticketWaits.stopByCode(code);
  }
}
