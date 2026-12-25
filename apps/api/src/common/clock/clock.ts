import { Global, Module } from '@nestjs/common';
import type { Clock } from '@/common/types/clock.js';

/** Injection token. Every "now" in business logic comes from here, so tests can move time. */
export const CLOCK = Symbol('CLOCK');

const systemClock: Clock = { now: () => new Date() };

@Global()
@Module({ providers: [{ provide: CLOCK, useValue: systemClock }], exports: [CLOCK] })
export class ClockModule {}
