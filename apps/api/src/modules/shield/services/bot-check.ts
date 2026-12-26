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
import type { TurnstileService } from '@/modules/shield/types/services.js';

/** How long a buyer who has solved it is not asked again for the same event. */
const PASS_REMEMBERED_SECONDS = HOUR_SECONDS;
/** Cloudflare takes a token for five minutes. */
const TOKEN_MS = 5 * MINUTE_MS;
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
/** Nobody has solved this one, so Cloudflare says no to it, if it says anything. */
const OUR_OWN_TOKEN = 'does-anybody-answer';
const FIGURES_KEPT_SECONDS = 90 * DAY_SECONDS;
/** Until somebody has solved it. Before a hold the event was not looked up yet, so anyone could ask about made-up ones. */
const QUESTION_KEPT_SECONDS = HOUR_SECONDS;

/** Trouble that is not about the token. Anything else Cloudflare says against it is a no, or a bot could look for words that let it in. */
const NOT_THE_TOKEN: ReadonlySet<string> = new Set([
  'missing-input-secret',
  'invalid-input-secret',
  'internal-error',
]);
const turnstileAnswerSchema = z.object({
  success: z.boolean(),
  'error-codes': z.array(z.string()).default([]),
});

const checkKeys = (eventId: string) => ({
  passed: (buyerId: string) => `shield:{${eventId}}:passed:${buyerId}`,
  /** Each counts people without keeping who they were (HyperLogLog). */
  asked: `shield:{${eventId}}:asked`,
  through: `shield:{${eventId}}:through`,
  unchecked: `shield:{${eventId}}:unchecked`,
});

type CheckKeys = ReturnType<typeof checkKeys>;

/** Without keys it is off. */
@Injectable()
export class BotCheck implements OnModuleInit {
  private readonly logger = new Logger('BotCheck');
  /** Null when it is off. */
  private readonly service: TurnstileService | null;
  /** How many questions are on their way. */
  private asking = 0;
  /** When a question first went wrong since Cloudflare last said yes or no to one. */
  private troubleSince: number | null = null;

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
  async requirePassed(eventId: string, buyerId: string, token: string | undefined): Promise<void> {
    if (!this.service) {
      return;
    }
    const keys = checkKeys(eventId);
    if (await this.tryValkey(() => this.valkey.exists(keys.passed(buyerId)), 0)) {
      return;
    }
    const isOverLimit =
      (await countRequest(this.valkey, `ratelimit:check:${buyerId}`, REQUESTS_PER_MINUTE)) > 0;
    if (!isOverLimit) {
      this.countAsked(keys, buyerId);
    }
    if (!token) {
      throw checkRequiredError(this.service);
    }

    const isWorthAsking = !isOverLimit && token.length <= MAX_TOKEN_LENGTH;
    const verdict = isWorthAsking
      ? await this.judgeToken(this.service, token)
      : BOT_CHECK_VERDICT.REFUSED;
    switch (verdict) {
      case BOT_CHECK_VERDICT.REFUSED:
        throw new DomainError(SHIELD_ERROR.CHECK_FAILED, 'The check did not work. Try again.');
      case BOT_CHECK_VERDICT.SOLVED:
        await this.tryValkey(
          () => this.valkey.set(keys.passed(buyerId), '1', 'EX', PASS_REMEMBERED_SECONDS),
          null,
        );
        return this.countThrough(keys, buyerId, keys.through);
      case BOT_CHECK_VERDICT.NO_ANSWER:
        // The queue and the limits still hold. Refusing everybody would end the sale for a trouble that is not theirs
        return this.countThrough(keys, buyerId, keys.through, keys.unchecked);
    }
  }

  /** Null when nobody was asked. */
  async loadFigures(eventId: string): Promise<CheckFigures | null> {
    const keys = checkKeys(eventId);
    const [asked, through, unchecked] = await Promise.all([
      this.valkey.pfcount(keys.asked),
      this.valkey.pfcount(keys.through),
      this.valkey.pfcount(keys.unchecked),
    ]);
    if (asked === 0) {
      return null;
    }
    // Each count is a close guess, and no part may be larger than the whole
    return {
      asked,
      through: Math.min(asked, through),
      unchecked: Math.min(asked, through, unchecked),
    };
  }

  private async judgeToken(service: TurnstileService, token: string): Promise<BotCheckVerdict> {
    // Before the token is marked as used, so that it still works for the next try
    if (this.asking >= MAX_ASKING) {
      throw checkBusyError();
    }
    this.asking++;
    try {
      const isNew = await this.markUsed(token);
      return isNew ? await this.askTurnstile(service, token) : BOT_CHECK_VERDICT.REFUSED;
    } catch (error) {
      return await this.judgeWithoutAnswer(service, describeError(error));
    } finally {
      this.asking--;
    }
  }

  /** Throws when the answer says nothing about the token. */
  private async askTurnstile(
    { url, secret }: TurnstileService,
    token: string,
  ): Promise<BotCheckVerdict> {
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
    const { data: answer } = turnstileAnswerSchema.safeParse(data);
    if (!answer) {
      if (status < 400) {
        throw new Error('an answer that cannot be read');
      }
      // Something in between may have stopped it for what is in it, and then says so in its own way
      this.logger.warn(`Turnstile refused a question with status ${status}, and the buyer with it`);
      return BOT_CHECK_VERDICT.REFUSED;
    }
    const trouble = answer['error-codes'].filter((code) => NOT_THE_TOKEN.has(code));
    if (trouble.length > 0) {
      throw new Error(trouble.join(', '));
    }
    this.troubleSince = null;
    return answer.success ? BOT_CHECK_VERDICT.SOLVED : BOT_CHECK_VERDICT.REFUSED;
  }

  /** One question without an answer is asked again. Only when nobody gets one, the buyer goes on without. */
  private async judgeWithoutAnswer(
    service: TurnstileService,
    reason: string,
  ): Promise<BotCheckVerdict> {
    const now = this.clock.now().getTime();
    this.troubleSince ??= now;
    const mayBeOutage = now - this.troubleSince >= OUTAGE_MS;
    if (mayBeOutage && !(await this.isAnswering(service))) {
      this.logger.error(`Turnstile does not answer, so a buyer goes on unchecked: ${reason}`);
      return BOT_CHECK_VERDICT.NO_ANSWER;
    }
    this.logger.warn(
      `Turnstile did not answer one question, so a buyer has to try again: ${reason}`,
    );
    throw checkBusyError();
  }

  /** Asked about a token of ours, because a bot may know one that makes every question of its own go wrong. */
  private isAnswering(service: TurnstileService): Promise<boolean> {
    return this.askTurnstile(service, OUR_OWN_TOKEN).then(
      () => true,
      () => false,
    );
  }

  /**
   * True the first time. Cloudflare notices a second use only after some seconds, and until then one solved check would serve a hundred
   * accounts.
   */
  private async markUsed(token: string): Promise<boolean> {
    const key = `shield:token:${createHash('sha256').update(token).digest('base64url')}`;
    const answer = await this.tryValkey(
      () => this.valkey.set(key, '1', 'PX', TOKEN_MS, 'NX'),
      WAS_SET,
    );
    return answer === WAS_SET;
  }

  private countAsked({ asked }: CheckKeys, buyerId: string): void {
    void this.tryValkey(
      () =>
        this.valkey.multi().pfadd(asked, buyerId).expire(asked, QUESTION_KEPT_SECONDS, 'NX').exec(),
      null,
    );
  }

  private countThrough(
    { asked, through, unchecked }: CheckKeys,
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
    void this.tryValkey(() => write.exec(), null);
  }

  /** Without Valkey nobody is known to have passed, so everyone is asked each time. */
  private async tryValkey<Answer>(
    command: () => Promise<Answer>,
    otherwise: Answer,
  ): Promise<Answer> {
    try {
      assertConnected(this.valkey);
      return await command();
    } catch (error) {
      this.logger.warn(`Check without Valkey: ${describeError(error)}`);
      return otherwise;
    }
  }
}

const checkRequiredError = ({ url, siteKey }: TurnstileService) =>
  new DomainError(CHECK_REQUIRED, 'Your browser has to pass a quick check first.', {
    siteKey,
    script: `${url}/api.js?render=explicit`,
  } satisfies CheckNeeded);

const checkBusyError = () =>
  new UnavailableError(
    SHIELD_ERROR.CHECK_BUSY,
    'The check is very busy right now. Try again in a moment.',
  );
