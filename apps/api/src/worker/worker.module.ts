import {
  Inject,
  Injectable,
  Logger,
  Module,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Admin } from '@platformatic/kafka';
import { ValkeyModule } from '@/common/cache/valkey.module.js';
import { ClockModule } from '@/common/clock/clock.js';
import { DbModule } from '@/common/db/db.module.js';
import { BOOKING_EVENTS_TOPIC } from '@/common/events/domain-events.js';
import { MailModule } from '@/common/mail/mail.module.js';
import { StorageModule } from '@/common/storage/storage.module.js';
import { ConfigModule } from '@/config/config.module.js';
import { ENV, type Env } from '@/config/env.js';
import { retryUntilDone } from '@/worker/helpers/until-stopped.js';
import { BookingEmails } from '@/worker/services/booking-emails.js';
import { FileQueue } from '@/worker/services/file-queue.js';
import { MailContextLoader } from '@/worker/services/mail-context-loader.js';
import { MailSender } from '@/worker/services/mail-sender.js';
import { OutboxRelay } from '@/worker/services/outbox-relay.js';
import { PictureChecker } from '@/worker/services/picture-checker.js';
import { PlacesBack } from '@/worker/services/places-back.js';
import { VideoChecker } from '@/worker/services/video-checker.js';
import { WebhookFanOut } from '@/worker/services/webhook-fan-out.js';
import { WebhookSender } from '@/worker/services/webhook-sender.js';
import { WebhookTransport } from '@/worker/services/webhook-transport.js';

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
    private readonly webhookFanOut: WebhookFanOut,
    private readonly webhookSender: WebhookSender,
    private readonly pictures: PictureChecker,
    private readonly videos: VideoChecker,
    private readonly mails: MailSender,
    private readonly placesBack: PlacesBack,
  ) {}

  onApplicationBootstrap(): void {
    const { signal } = this.stopping;
    // Pictures, videos and our own mails do not wait for Kafka
    this.running = Promise.all([
      this.followSales(signal),
      this.pictures.run(signal),
      this.videos.run(signal),
      this.mails.run(signal),
      this.placesBack.run(signal),
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopping.abort();
    await this.running;
  }

  private async followSales(signal: AbortSignal): Promise<void> {
    await retryUntilDone(signal, this.logger, () => this.createTopic());
    await Promise.all(
      [this.relay, this.emails, this.webhookFanOut, this.webhookSender].map((part) =>
        part.run(signal),
      ),
    );
  }

  // ponytail: one replica, for the single local broker; production creates the topic with its infrastructure (Phase 8).
  private async createTopic(): Promise<void> {
    const admin = new Admin({
      clientId: 'kataar-worker',
      bootstrapBrokers: this.env.KAFKA_BROKERS,
    });
    try {
      if (!(await admin.listTopics()).includes(BOOKING_EVENTS_TOPIC)) {
        await admin.createTopics({ topics: [BOOKING_EVENTS_TOPIC], partitions: 6, replicas: 1 });
      }
    } catch (error) {
      // Another worker starting at the same moment may have created it first.
      if (!(await admin.listTopics()).includes(BOOKING_EVENTS_TOPIC)) {
        throw error;
      }
    } finally {
      await admin.close();
    }
  }
}

@Module({
  imports: [ConfigModule, ClockModule, DbModule, MailModule, StorageModule, ValkeyModule],
  providers: [
    OutboxRelay,
    BookingEmails,
    FileQueue,
    MailContextLoader,
    MailSender,
    PictureChecker,
    PlacesBack,
    VideoChecker,
    WebhookFanOut,
    WebhookSender,
    WebhookTransport,
    WorkerRuntime,
  ],
})
export class WorkerModule {}
