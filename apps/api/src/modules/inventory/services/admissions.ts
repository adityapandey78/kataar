import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { ADMISSION_MS, TOKEN_PURPOSE, importTokenKey, verifyToken, roomKeys } from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { CLOCK } from '@/common/clock/clock.js';
import { describeError } from '@/common/errors/describe-error.js';
import type { Clock } from '@/common/types/clock.js';
import { ENV, type Env } from '@/config/env.js';

// KEYS: admitted, places. ARGV: buyer, when the turn ends that they bought in. A place they took after that turn stays, and so
// does a turn that they have been given with it.
const FINISH = `
  if redis.call('HGET', KEYS[1], ARGV[1]) ~= ARGV[2] then return end
  redis.call('HDEL', KEYS[1], ARGV[1])
  redis.call('HDEL', KEYS[2], ARGV[1])`;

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
    this.key = importTokenKey(env.GATE_SECRET);
  }

  /** When this buyer was let in, or null. An admission is signed for one buyer and one event, so nobody else's helps. */
  async verifyAdmission(
    admission: string | undefined,
    eventId: string,
    buyerId: string,
  ): Promise<Date | null> {
    if (!admission) {
      return null;
    }
    const note = await verifyToken(
      await this.key,
      TOKEN_PURPOSE.ADMISSION,
      admission,
      this.clock.now(),
    );
    const isTheirs = note?.eventId === eventId && note.buyerId === buyerId;
    return isTheirs ? new Date(note.until - ADMISSION_MS) : null;
  }

  /** Whoever has seats makes room for the next. Never fails or delays the caller: the admission ends by itself. */
  leaveRoom(eventId: string, buyerId: string): void {
    this.valkey
      .zrem(roomKeys(eventId).inside, buyerId)
      .catch((error: unknown) =>
        this.logger.warn(`Buyer still counts as choosing: ${describeError(error)}`),
      );
  }

  /** A turn is good for one purchase. Without this the buyer would find that out on their next hold, which is refused in any case. */
  endTurn(eventId: string, buyerId: string, admittedAt: Date): void {
    const { admitted, places } = roomKeys(eventId);
    this.valkey
      .eval(FINISH, 2, admitted, places, buyerId, admittedAt.getTime() + ADMISSION_MS)
      .catch((error: unknown) =>
        this.logger.warn(`Turn not ended after a purchase: ${describeError(error)}`),
      );
  }
}
