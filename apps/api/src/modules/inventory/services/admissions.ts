import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { ADMISSION_MS, noteKey, readNote, roomKeys } from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { describeError } from '@/common/errors/describe-error.js';
import { ENV, type Env } from '@/config/env.js';

/** Whom the gate let in from an event's waiting room. */
@Injectable()
export class Admissions {
  private readonly logger = new Logger('Admissions');
  private readonly key;

  constructor(
    @Inject(ENV) env: Env,
    @Inject(VALKEY) private readonly valkey: Redis,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {
    this.key = noteKey(env.GATE_SECRET);
  }

  /** When this buyer was let in, or null. An admission is signed for one buyer and one event, so nobody else's helps. */
  async admittedAt(admission: string | undefined, eventId: string, buyerId: string): Promise<Date | null> {
    if (!admission) return null;
    const note = await readNote(await this.key, 'admission', admission, this.clock.now());
    return note?.eventId === eventId && note.buyerId === buyerId ? new Date(note.until - ADMISSION_MS) : null;
  }

  /** Whoever has seats makes room for the next. Never fails or delays the caller: the admission ends by itself. */
  leave(eventId: string, buyerId: string): void {
    this.valkey.zrem(roomKeys(eventId).inside, buyerId).catch((error: unknown) => this.logger.warn(`Buyer still counts as choosing: ${describeError(error)}`));
  }
}
