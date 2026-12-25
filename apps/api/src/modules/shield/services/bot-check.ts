import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import axios from 'axios';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import {
  CHECK_REQUIRED,
  type CheckFigures,
  type CheckNeeded,
  DAY_SECONDS,
  HOUR_SECONDS,
  MINUTE_MS,
  SHIELD_ERROR,
} from '@kataar/shared';
import { assertConnected, VALKEY } from '@/common/cache/valkey.module.js';
import { CLOCK } from '@/common/clock/clock.js';
import { ENVIRONMENT } from '@/common/constants/environment.js';
import { describeError } from '@/common/errors/describe-error.js';
import { DomainError, UnavailableError } from '@/common/errors/domain-error.js';
import { countRequest } from '@/common/http/rate-limit.js';
import type { Clock } from '@/common/types/clock.js';
import { ENV, type Env } from '@/config/env.js';
import { BOT_CHECK_VERDICT, type BotCheckVerdict } from '@/modules/shield/constants/bot-check.js';

/** How long a buyer who has solved it is not asked again for the same event. */
const PASSED_SECONDS = HOUR_SECONDS;
/** Cloudflare takes a token for five minutes. */
const TOKEN_MS = 5 * MINUTE_MS;
/** Valkey's answer when it has written a key. */
const WAS_SET = 'OK';
const MAX_TOKEN_LENGTH = 2048;
/** Of one account. A person needs two, and a script must not use up our memory, or what Cloudflare answers us. */
const REQUESTS_PER_MINUTE = 10;
/**
 * Questions on their way to Cloudflare. Without an end to it, a flood of made-up checks would keep this process so busy that the
 * answers come too late, and that must not look as if Cloudflare were down.
 * ponytail: for each process and not measured yet; the load test says whether an opening needs more
 */
const MAX_ASKING = 100;
/** Whoever waits for Cloudflare waits with a finger on "Hold tickets". */
const GIVE_UP_MS = 2_000;
/** For so long nobody may have had an answer before buyers go on without. One question that goes wrong may be the bot's own doing. */
const OUTAGE_MS = 10_000;
const FIGURES_KEPT_SECONDS = 90 * DAY_SECONDS;
/** Until somebody has solved it. Before a hold the event was not looked up yet, so anyone could ask about made-up ones. */
const QUESTION_KEPT_SECONDS = HOUR_SECONDS;

/** Trouble that is not about the token. Anything else Cloudflare says against it is a no, or a bot could look for words that let it in. */
const NOT_THE_TOKEN: ReadonlySet<string> = new Set([
  'missing-input-secret',
  'invalid-input-secret',
  'internal-error',
]);
const siteverifyAnswer = z.object({
  success: z.boolean(),
  'error-codes': z.array(z.string()).default([]),
});

const checkBusy = () =>
  new UnavailableError(
    SHIELD_ERROR.CHECK_BUSY,
    'The check is very busy right now. Try again in a moment.',
  );

const checkKeys = (eventId: string) => ({
  passed: (buyerId: string) => `shield:{${eventId}}:passed:${buyerId}`,
  /** Each counts people without keeping who they were (HyperLogLog). */
  asked: `shield:{${eventId}}:asked`,
  through: `shield:{${eventId}}:through`,
  unchecked: `shield:{${eventId}}:unchecked`,
});

/**
 * Makes an account cost something: before a buyer queues or holds, their browser solves Cloudflare's check (Turnstile), which most
 * people never see. Without keys it is off.
 */
@Injectable()
export class BotCheck implements OnModuleInit {
  private readonly logger = new Logger('BotCheck');
  /** Null when it is off. */
  private readonly service: { url: string; siteKey: string; secret: string } | null;
  /** How many questions are on their way, and when Cloudflare last said yes or no to one. */
  private asking = 0;
  private answeredAt = 0;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(VALKEY) private readonly valkey: Redis,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {
    const {
      TURNSTILE_API_URL: url,
      TURNSTILE_SITE_KEY: siteKey,
      TURNSTILE_SECRET_KEY: secret,
    } = env;
    this.service = siteKey && secret ? { url, siteKey, secret } : null;
  }

  onModuleInit(): void {
    if (!this.service && this.env.NODE_ENV === ENVIRONMENT.PRODUCTION) {
      this.logger.warn(
        'Buyers are not checked for bots: TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are not set',
      );
    }
  }

  /** Returns once the buyer has solved the check for this event, now with `token` or in the last hour. Not inside a transaction. */
  async require(eventId: string, buyerId: string, token: string | undefined): Promise<void> {
    if (!this.service) {
      return;
    }
    const keys = checkKeys(eventId);
    if (await this.ask(() => this.valkey.exists(keys.passed(buyerId)), 0)) {
      return;
    }
    const tooMany =
      (await countRequest(this.valkey, `ratelimit:check:${buyerId}`, REQUESTS_PER_MINUTE)) > 0;
    if (!tooMany) {
      void this.ask(
        () =>
          this.valkey
            .multi()
            .pfadd(keys.asked, buyerId)
            .expire(keys.asked, QUESTION_KEPT_SECONDS, 'NX')
            .exec(),
        null,
      );
    }
    if (!token) {
      const { siteKey, url } = this.service;
      throw new DomainError(CHECK_REQUIRED, 'Your browser has to pass a quick check first.', {
        siteKey,
        script: `${url}/api.js?render=explicit`,
      } satisfies CheckNeeded);
    }
    switch (
      tooMany || token.length > MAX_TOKEN_LENGTH
        ? 'refused'
        : await this.verdict(this.service, token)
    ) {
      case BOT_CHECK_VERDICT.REFUSED:
        throw new DomainError(SHIELD_ERROR.CHECK_FAILED, 'The check did not work. Try again.');
      case BOT_CHECK_VERDICT.SOLVED:
        await this.ask(
          () => this.valkey.set(keys.passed(buyerId), '1', 'EX', PASSED_SECONDS),
          null,
        );
        return this.countIn(keys, buyerId, keys.through);
      case BOT_CHECK_VERDICT.NO_ANSWER:
        // The queue and the limits still hold. Refusing everybody would end the sale for a trouble that is not theirs
        return this.countIn(keys, buyerId, keys.through, keys.unchecked);
    }
  }

  /** Null when nobody was asked. */
  async figures(eventId: string): Promise<CheckFigures | null> {
    const keys = checkKeys(eventId);
    const [asked, through, unchecked] = await Promise.all(
      [keys.asked, keys.through, keys.unchecked].map((key) => this.valkey.pfcount(key)),
    );
    // Each count is a close guess, and no part may be larger than the whole
    return asked
      ? {
          asked,
          through: Math.min(asked, through!),
          unchecked: Math.min(asked, through!, unchecked!),
        }
      : null;
  }

  private async verdict(
    { url, secret }: NonNullable<BotCheck['service']>,
    token: string,
  ): Promise<BotCheckVerdict> {
    // Before the token is marked as used, so that it still works for the next try
    if (this.asking >= MAX_ASKING) {
      throw checkBusy();
    }
    this.asking++;
    try {
      if (!(await this.isNew(token))) {
        return BOT_CHECK_VERDICT.REFUSED;
      }
      const { status, data } = await axios.post<unknown>(
        `${url}/siteverify`,
        { secret, response: token },
        // Our key goes nowhere else, neither by a redirect nor by a proxy from the environment. 429 says that they take no more
        // questions from us, and nothing about this one
        {
          signal: AbortSignal.timeout(GIVE_UP_MS),
          maxRedirects: 0,
          proxy: false,
          validateStatus: (code) => code < 300 || (code >= 400 && code < 500 && code !== 429),
        },
      );
      const { data: answer } = siteverifyAnswer.safeParse(data);
      if (answer) {
        const trouble = answer['error-codes'].filter((code) => NOT_THE_TOKEN.has(code));
        if (trouble.length > 0) {
          throw new Error(trouble.join(', '));
        }
        this.answeredAt = this.clock.now().getTime();
        return answer.success ? BOT_CHECK_VERDICT.SOLVED : BOT_CHECK_VERDICT.REFUSED;
      }
      if (status < 400) {
        throw new Error('an answer that cannot be read');
      }
      // Something in between may have stopped it for what is in it, and then says so in its own way
      this.logger.warn(`Turnstile refused a question with status ${status}, and the buyer with it`);
      return BOT_CHECK_VERDICT.REFUSED;
    } catch (error) {
      const trouble = describeError(error);
      if (this.clock.now().getTime() - this.answeredAt < OUTAGE_MS) {
        this.logger.warn(
          `Turnstile did not answer one question, so a buyer has to try again: ${trouble}`,
        );
        throw checkBusy();
      }
      this.logger.error(`Turnstile does not answer, so a buyer goes on unchecked: ${trouble}`);
      return BOT_CHECK_VERDICT.NO_ANSWER;
    } finally {
      this.asking--;
    }
  }

  /** Cloudflare notices a second use only after some seconds. Until then one solved check would serve a hundred accounts. */
  private async isNew(token: string): Promise<boolean> {
    const key = `shield:token:${createHash('sha256').update(token).digest('base64url')}`;
    return (
      (await this.ask(() => this.valkey.set(key, '1', 'PX', TOKEN_MS, 'NX'), WAS_SET)) === WAS_SET
    );
  }

  private countIn(
    { asked, through, unchecked }: ReturnType<typeof checkKeys>,
    buyerId: string,
    ...counts: string[]
  ): void {
    const write = this.valkey.multi();
    for (const key of [asked, ...counts]) {
      write.pfadd(key, buyerId);
    }
    for (const key of [asked, through, unchecked]) {
      write.expire(key, FIGURES_KEPT_SECONDS);
    }
    void this.ask(() => write.exec(), null);
  }

  /** Without Valkey nobody is known to have passed, so everyone is asked each time. */
  private async ask<Answer>(question: () => Promise<Answer>, otherwise: Answer): Promise<Answer> {
    try {
      assertConnected(this.valkey);
      return await question();
    } catch (error) {
      this.logger.warn(`Check without Valkey: ${describeError(error)}`);
      return otherwise;
    }
  }
}
