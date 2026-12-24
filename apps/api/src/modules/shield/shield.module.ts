import { Module } from '@nestjs/common';
import { BotCheck } from '@/modules/shield/services/bot-check.js';

/** Tells people from programs. Knows no other module, so any of them can use it. */
@Module({ providers: [BotCheck], exports: [BotCheck] })
export class ShieldModule {}
