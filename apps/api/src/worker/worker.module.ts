import { Inject, Injectable, Logger, Module, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { Admin } from '@platformatic/kafka';
import { DbModule } from '@/common/db/db.module.js';
import { BOOKING_EVENTS_TOPIC } from '@/common/events/domain-events.js';
import { MailModule } from '@/common/mail/mail.module.js';
import { ConfigModule } from '@/config/config.module.js';
import { ENV, type Env } from '@/config/env.js';
import { retryUntilDone } from '@/worker/helpers/until-stopped.js';
import { BookingEmails } from '@/worker/services/booking-emails.js';
import { OutboxRelay } from '@/worker/services/outbox-relay.js';

/** Starts the relay and the consumers, and lets each finish what it is doing on shutdown. */
@Injectable()
export class WorkerRuntime implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('WorkerRuntime');
  private readonly stopping = new AbortController();
  private running: Promise<unknown> = Promise.resolve();

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly relay: OutboxRelay,
    private readonly emails: BookingEmails,
  ) {}

  onApplicationBootstrap(): void {
    this.running = this.run(this.stopping.signal);
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopping.abort();
    await this.running;
  }

  private async run(signal: AbortSignal): Promise<void> {
    await retryUntilDone(signal, this.logger, () => this.createTopic());
    await Promise.all([this.relay.run(signal), this.emails.run(signal)]);
  }

  // ponytail: one replica, for the single local broker; production creates the topic with its infrastructure (Phase 8).
  private async createTopic(): Promise<void> {
    const admin = new Admin({ clientId: 'kataar-worker', bootstrapBrokers: this.env.KAFKA_BROKERS });
    try {
      if (!(await admin.listTopics()).includes(BOOKING_EVENTS_TOPIC)) {
        await admin.createTopics({ topics: [BOOKING_EVENTS_TOPIC], partitions: 6, replicas: 1 });
      }
    } catch (error) {
      // Another worker starting at the same moment may have created it first.
      if (!(await admin.listTopics()).includes(BOOKING_EVENTS_TOPIC)) throw error;
    } finally {
      await admin.close();
    }
  }
}

@Module({ imports: [ConfigModule, DbModule, MailModule], providers: [OutboxRelay, BookingEmails, WorkerRuntime] })
export class WorkerModule {}
