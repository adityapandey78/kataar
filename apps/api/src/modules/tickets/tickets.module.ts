import { Module } from '@nestjs/common';
import { TicketsService } from './services/tickets.service.js';

@Module({ providers: [TicketsService], exports: [TicketsService] })
export class TicketsModule {}
