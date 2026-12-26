import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { MINUTE_MS } from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { describeError } from '@/common/errors/describe-error.js';
import { LIVE_SEAT_STATE, type LiveSeatState } from '@/modules/inventory/constants/inventory.js';

/** Unwatched events drop out of Valkey after this long; watched ones are rebuilt far more often. */
const TTL_MS = MINUTE_MS;

const seatsKey = (eventId: string) => `live:{${eventId}}:seats`;
const changesKey = (eventId: string) => `live:{${eventId}}:changes`;

// KEYS: seats, changes. ARGV: 1 (free) or 0 (taken), then seat indexes.
// Changes nothing for an event nobody watches. While a rebuild reads Postgres, changes are also kept aside for it.
const MARK = `
  local live = redis.call('EXISTS', KEYS[1]) == 1
  local rebuilding = redis.call('EXISTS', KEYS[2]) == 1
  for i = 2, #ARGV do
    if live then redis.call('SETBIT', KEYS[1], ARGV[i], ARGV[1]) end
    if rebuilding then redis.call('RPUSH', KEYS[2], ARGV[i] .. ':' .. ARGV[1]) end
  end`;

const BEGIN = `
  redis.call('DEL', KEYS[2])
  redis.call('RPUSH', KEYS[2], '')
  redis.call('PEXPIRE', KEYS[2], ARGV[1])`;

// Stores what Postgres said, then repeats the changes made since it was asked, so none is undone.
const FINISH = `
  redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
  for _, change in ipairs(redis.call('LRANGE', KEYS[2], 1, -1)) do
    local index, free = string.match(change, '^(%d+):(%d)$')
    redis.call('SETBIT', KEYS[1], index, free)
  end
  redis.call('DEL', KEYS[2])`;

/**
 * Which seats of a watched event are free, as one bit each in Valkey, for showing to viewers. Postgres decides who
 * gets a seat; this copy only has to be recent. It is rebuilt every few seconds, so a lost update corrects itself.
 */
@Injectable()
export class LiveSeats {
  private readonly logger = new Logger('LiveSeats');

  constructor(@Inject(VALKEY) private readonly valkey: Redis) {}

  /** Call after the change commits. Never fails or delays the caller: the next rebuild covers a missed update. */
  mark(eventId: string, seatIndexes: number[], state: LiveSeatState): void {
    if (seatIndexes.length === 0) {
      return;
    }
    this.valkey
      .eval(
        MARK,
        2,
        seatsKey(eventId),
        changesKey(eventId),
        state === LIVE_SEAT_STATE.FREE ? 1 : 0,
        ...seatIndexes,
      )
      .catch((error: unknown) =>
        this.logger.warn(`Live seats not updated: ${describeError(error)}`),
      );
  }

  read(eventId: string): Promise<Buffer | null> {
    return this.valkey.getBuffer(seatsKey(eventId));
  }

  /** Replaces the copy with what `readFromDatabase` returns. One rebuild at a time per event (the caller's lock). */
  async rebuild(eventId: string, readFromDatabase: () => Promise<Buffer>): Promise<void> {
    const keys = [seatsKey(eventId), changesKey(eventId)] as const;
    await this.valkey.eval(BEGIN, 2, ...keys, TTL_MS);
    const seats = await readFromDatabase();
    await this.valkey.eval(FINISH, 2, ...keys, seats, TTL_MS);
  }
}
