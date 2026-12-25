import { Inject, Injectable } from '@nestjs/common';
import { CLOCK } from '@/common/clock/clock.js';
import type { Clock } from '@/common/types/clock.js';
import type { Kept } from '@/modules/discover/types/services.js';

/** Long enough for the crowd that comes when a sale is announced, and too short for anybody to notice. */
const KEEP_MS = 15_000;
/** Whoever asks for something else each time must not fill the memory. About 25 MB at the very most. */
const MOST_KEPT = 500;

/**
 * In each process, the same question reaches the database once in this time, however many people ask it.
 * Not in Valkey: strangers choose the questions, and could fill what the waiting room runs on.
 */
@Injectable()
export class KeptAnswersService {
  /** The one that nobody has asked for the longest time comes first. */
  private readonly kept = new Map<string, Kept>();

  constructor(@Inject(CLOCK) private readonly clock: Clock) {}

  /** `question` must hold everything that the answer depends on, and nothing about who asks. Nobody may change the answer. */
  of<T>(question: object, ask: () => Promise<T>): Promise<T> {
    const key = JSON.stringify(question);
    const now = this.clock.now().getTime();
    const before = this.kept.get(key);
    const entry =
      before && before.until > now
        ? before
        : { until: now + KEEP_MS, answer: this.asked(key, ask) };
    this.kept.delete(key);
    this.kept.set(key, entry);
    if (this.kept.size > MOST_KEPT) {
      this.kept.delete(this.kept.keys().next().value!);
    }
    return entry.answer as Promise<T>;
  }

  /** An error is told to those who wait for it, and not kept for the next. */
  private async asked<T>(key: string, ask: () => Promise<T>): Promise<T> {
    try {
      return await ask();
    } catch (error) {
      this.kept.delete(key);
      throw error;
    }
  }
}
