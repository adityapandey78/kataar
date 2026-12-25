import { Module } from '@nestjs/common';
import {
  GreetingLinksController,
  GreetingsController,
} from '@/modules/greetings/controllers/greetings.controller.js';
import { GreetingLinksService } from '@/modules/greetings/services/greeting-links.service.js';
import { GreetingsService } from '@/modules/greetings/services/greetings.service.js';
import { MediaModule } from '@/modules/media/media.module.js';

@Module({
  imports: [MediaModule],
  controllers: [GreetingsController, GreetingLinksController],
  providers: [GreetingsService, GreetingLinksService],
  exports: [GreetingsService],
})
export class GreetingsModule {}
