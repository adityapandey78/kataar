import { Module } from '@nestjs/common';
import { TicketsService } from '@/modules/tickets/services/tickets.service.js';

@Module({ providers: [TicketsService], exports: [TicketsService] })
export class TicketsModule {}
