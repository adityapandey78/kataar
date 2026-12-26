import { Inject, Injectable } from '@nestjs/common';
import { LRUCache } from 'lru-cache';
import { SECOND_MS } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import type { Clock } from '@/common/types/clock.js';

/** Long enough for the crowd that comes when a sale is announced, and too short for anybody to notice. */
const KEEP_MS = 15 * SECOND_MS;
/** Whoever asks for something else each time must not fill the memory. About 25 MB at the very most. */
const MAX_ANSWERS = 500;

/**
 * In each process, the same question reaches the database once in this time, however many people ask it.
 * Not in Valkey: strangers choose the questions, and could fill what the waiting room runs on.
 */
@Injectable()
export class ResponseCache {
  private readonly answers: LRUCache<string, Promise<unknown>>;

  constructor(@Inject(CLOCK) clock: Clock) {
    this.answers = new LRUCache({
      max: MAX_ANSWERS,
      ttl: KEEP_MS,
      ttlResolution: 0,
      perf: { now: () => clock.now().getTime() },
    });
  }

  /** `question` must hold everything that the answer depends on, and nothing about who asks. Nobody may change the answer. */
  getOrLoad<T>(question: object, load: () => Promise<T>): Promise<T> {
    const key = JSON.stringify(question);
    const known = this.answers.get(key) as Promise<T> | undefined;
    if (known) {
      return known;
    }
    const answer = load();
    this.answers.set(key, answer);
    // An error is told to those who wait for it, and not kept for the next
    answer.catch(() => this.answers.delete(key));
    return answer;
  }
}
