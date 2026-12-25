import { Inject, Injectable, Logger } from '@nestjs/common';
import { Producer, stringSerializers } from '@platformatic/kafka';
import { asc, inArray, sql } from 'drizzle-orm';
import { DB } from '@/common/db/db.js';
import { outboxEvents } from '@/common/db/schema/index.js';
import { BOOKING_EVENTS_TOPIC } from '@/common/events/domain-events.js';
import type { Db } from '@/common/types/db.js';
import { ENV, type Env } from '@/config/env.js';
import { pause, untilStopped } from '@/worker/helpers/until-stopped.js';

const BATCH = 500;
const IDLE_MS = 250;
/** Any fixed number: names the lock that keeps one relay publishing at a time. */
const RELAY_LOCK = 7_203_001;

/**
 * Moves events from the outbox to Kafka. Rows are deleted only after every in-sync broker has the messages, so a
 * crash in between publishes them again (consumers skip repeats) and never loses one.
 */
@Injectable()
export class OutboxRelay {
  private readonly logger = new Logger('OutboxRelay');
  private readonly producer: Producer<string, string, string, string>;

  constructor(
    @Inject(ENV) env: Env,
    @Inject(DB) private readonly db: Db,
  ) {
    this.producer = new Producer({
      clientId: 'kataar-relay',
      bootstrapBrokers: env.KAFKA_BROKERS,
      serializers: stringSerializers,
    });
  }

  async run(signal: AbortSignal): Promise<void> {
    await untilStopped(signal, this.logger, async () => {
      if ((await this.relayBatch()) < BATCH) {
        await pause(IDLE_MS, signal);
      }
    });
    await this.producer.close();
  }

  private relayBatch(): Promise<number> {
    return this.db.transaction(async (tx) => {
      // One relay at a time, so one booking's events are published in the order they happened.
      const { rows } = await tx.execute<{ locked: boolean }>(
        sql`select pg_try_advisory_xact_lock(${RELAY_LOCK}) as locked`,
      );
      if (!rows[0]?.locked) {
        return 0;
      }
      const events = await tx
        .select()
        .from(outboxEvents)
        .orderBy(asc(outboxEvents.id))
        .limit(BATCH);
      if (events.length === 0) {
        return 0;
      }

      await this.producer.send({
        messages: events.map((event) => ({
          topic: BOOKING_EVENTS_TOPIC,
          key: event.bookingId,
          value: JSON.stringify(event),
        })),
        acks: -1,
      });
      await tx.delete(outboxEvents).where(
        inArray(
          outboxEvents.id,
          events.map((event) => event.id),
        ),
      );
      return events.length;
    });
  }
}
