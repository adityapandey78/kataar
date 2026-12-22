import { Module } from '@nestjs/common';
import { HealthController } from '@/modules/health/controllers/health.controller.js';

@Module({ controllers: [HealthController] })
export class HealthModule {}
