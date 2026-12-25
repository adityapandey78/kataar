import { randomUUID } from 'node:crypto';
import { createHistogram, type RecordableHistogram } from 'node:perf_hooks';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import type { Redis } from 'ioredis';
import { roomKeys } from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { describeError } from '@/common/errors/describe-error.js';

const REPORT_MS = 2_000;
/** Until just after the next report, so that one slow moment is not counted for longer than it lasted. */
const KEPT_SECONDS = 3;

/**
 * Tells the gate how long holds take, which decides how many buyers it lets in. Event by event, and only for buyers it did let in:
 * another organizer's busy sale, or a crowd that is refused at the door, must not change how fast a queue moves.
 */
@Injectable()
export class HoldSpeed implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('HoldSpeed');
  private readonly processId = randomUUID();
  private readonly durations = new Map<string, RecordableHistogram>();
  private timer: NodeJS.Timeout | null = null;

  constructor(@Inject(VALKEY) private readonly valkey: Redis) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.report(), REPORT_MS).unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  async measure<Result>(eventId: string, hold: () => Promise<Result>): Promise<Result> {
    const started = performance.now();
    try {
      return await hold();
    } finally {
      const durations = this.durations.get(eventId) ?? createHistogram();
      durations.record(Math.max(1, Math.round((performance.now() - started) * 1000)));
      this.durations.set(eventId, durations);
    }
  }

  /** Never fails. Without Valkey there is no queue to tell either. */
  async report(): Promise<void> {
    const measured = [...this.durations];
    this.durations.clear();
    try {
      await Promise.all(
        measured.map(([eventId, durations]) =>
          this.valkey.call(
            'HSETEX',
            roomKeys(eventId).holdSpeed,
            'EX',
            KEPT_SECONDS,
            'FIELDS',
            1,
            this.processId,
            durations.percentile(99) / 1000,
          ),
        ),
      );
    } catch (error) {
      this.logger.warn(`Hold speed not reported: ${describeError(error)}`);
    }
  }
}
