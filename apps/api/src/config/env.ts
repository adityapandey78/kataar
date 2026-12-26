import { z } from 'zod';
import { ENVIRONMENT, ENVIRONMENTS } from '@/common/constants/environment.js';
import { MAX_PLATFORM_FEE_BPS } from '@/common/constants/ledger.js';

const secret = z.string().min(1).optional();

/** Mail to it is caught on this machine. In production it would go nowhere. */
const LOCAL_SUPPORT_EMAIL = 'help@kataar.test';

/** How the keys of `.env.example` begin. Whoever knows ours can make tickets and sign in as anybody. */
const KEY_THAT_EVERYBODY_KNOWS = /^(local-dev-|a2F0YWFyLWxvY2Fs)/;
const OUR_KEYS = [
  'BETTER_AUTH_SECRET',
  'GATE_SECRET',
  'TICKET_SIGNING_KEY',
  'WEBHOOK_SIGNING_KEY',
] as const;

/** Said on purpose, for an API that visitors reach directly. */
const NO_PROXIES = 'none';
const proxyAddress = z
  .union([z.ipv4(), z.ipv6(), z.cidrv4(), z.cidrv6()])
  .refine((address) => !address.endsWith('/0'), 'the whole internet is no proxy');

const envSchema = z
  .object({
    NODE_ENV: z.enum(ENVIRONMENTS).default(ENVIRONMENT.DEVELOPMENT),
    PORT: z.coerce.number().int().positive().default(4100),
    API_URL: z.url(),
    WEB_URL: z.url(),
    /**
     * The addresses and networks of what stands in front: load balancers, and the website's own servers, which ask for their visitors.
     * Only they are believed when they say who is asking.
     */
    TRUSTED_PROXIES: z
      .string()
      .transform((list) =>
        list === NO_PROXIES ? [] : list.split(',').map((address) => address.trim()),
      )
      .pipe(z.array(proxyAddress))
      .optional(),
    DATABASE_URL: z.url(),
    VALKEY_URL: z.url(),
    /** Comma-separated host:port list. Only the worker connects to Kafka. */
    KAFKA_BROKERS: z
      .string()
      .min(1)
      .default('localhost:9192')
      .transform((brokers) => brokers.split(',').map((broker) => broker.trim())),
    BETTER_AUTH_SECRET: z.string().min(32),
    /** Signs ticket QR codes (Ed25519): 32 random bytes in base64url. Changing it invalidates codes scanners know. */
    TICKET_SIGNING_KEY: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    /** Every webhook signing secret is made from it: 32 random bytes in base64url. Changing it breaks them all. */
    WEBHOOK_SIGNING_KEY: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    /** The same as the gate's: they sign notes for each other with it. */
    GATE_SECRET: z.string().min(32),
    SMTP_URL: z.url(),
    MAIL_FROM: z.string().min(3),
    SUPPORT_EMAIL: z.email().default(LOCAL_SUPPORT_EMAIL),
    /** Requests per minute from one client address, and as many with one API key; 0 turns both limits off (load tests). */
    RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(0).default(1200),
    /** Kataar's fee on each sale, in basis points (200 = 2%), charged to the organizer. */
    PLATFORM_FEE_BPS: z.coerce.number().int().min(0).max(MAX_PLATFORM_FEE_BPS).default(200),
    /** Schema holding the workflow engine's tables, created by `db:migrate`. */
    DBOS_SCHEMA: z
      .string()
      .regex(/^[a-z_][a-z0-9_]{0,62}$/)
      .default('dbos'),
    // A payment provider is enabled when all of its credentials are set.
    RAZORPAY_API_URL: z.url().default('https://api.razorpay.com'),
    RAZORPAY_KEY_ID: secret,
    RAZORPAY_KEY_SECRET: secret,
    RAZORPAY_WEBHOOK_SECRET: secret,
    STRIPE_API_URL: z.url().default('https://api.stripe.com'),
    STRIPE_SECRET_KEY: secret,
    STRIPE_WEBHOOK_SECRET: secret,
    // The check for bots (Cloudflare Turnstile) is on when both keys are set.
    TURNSTILE_API_URL: z.url().default('https://challenges.cloudflare.com/turnstile/v0'),
    TURNSTILE_SITE_KEY: secret,
    TURNSTILE_SECRET_KEY: secret,
    // Pictures (Cloudflare R2, or any storage that speaks S3) are on when the two addresses and both keys are set. Neither address ends in a slash.
    MEDIA_STORAGE_URL: z.url().regex(/[^/]$/).optional(),
    MEDIA_STORAGE_KEY_ID: secret,
    MEDIA_STORAGE_SECRET: secret,
    MEDIA_UPLOADS_BUCKET: z.string().min(1).default('uploads'),
    MEDIA_PUBLIC_BUCKET: z.string().min(1).default('media'),
    /** The public bucket as browsers reach it: a domain of its own, so that no cookie of ours goes there. */
    MEDIA_PUBLIC_URL: z.url().regex(/[^/]$/).optional(),
    // The programs the worker makes videos with. Without a setting: `ffmpeg` and `ffprobe` as the machine finds them. Without them, videos are off and pictures work.
    FFMPEG_PATH: z.string().min(1).optional(),
    FFPROBE_PATH: z.string().min(1).optional(),
  })
  .superRefine((env, context) => {
    if (env.NODE_ENV === ENVIRONMENT.PRODUCTION && env.SUPPORT_EMAIL === LOCAL_SUPPORT_EMAIL) {
      context.addIssue({
        code: 'custom',
        message: 'an address that somebody reads is needed in production',
        path: ['SUPPORT_EMAIL'],
      });
    }
    if (env.NODE_ENV === ENVIRONMENT.PRODUCTION && !env.TRUSTED_PROXIES) {
      context.addIssue({
        code: 'custom',
        message: `needed in production, or all visitors share one limit: networks such as 10.0.0.0/8, or "${NO_PROXIES}"`,
        path: ['TRUSTED_PROXIES'],
      });
    }
    for (const name of OUR_KEYS) {
      if (env.NODE_ENV === ENVIRONMENT.PRODUCTION && KEY_THAT_EVERYBODY_KNOWS.test(env[name])) {
        context.addIssue({
          code: 'custom',
          message: 'production needs a key of its own, not the one of .env.example',
          path: [name],
        });
      }
    }
    const services = {
      Razorpay: [env.RAZORPAY_KEY_ID, env.RAZORPAY_KEY_SECRET, env.RAZORPAY_WEBHOOK_SECRET],
      Stripe: [env.STRIPE_SECRET_KEY, env.STRIPE_WEBHOOK_SECRET],
      Turnstile: [env.TURNSTILE_SITE_KEY, env.TURNSTILE_SECRET_KEY],
      'Picture storage': [
        env.MEDIA_STORAGE_URL,
        env.MEDIA_STORAGE_KEY_ID,
        env.MEDIA_STORAGE_SECRET,
        env.MEDIA_PUBLIC_URL,
      ],
    };
    for (const [name, credentials] of Object.entries(services)) {
      const set = credentials.filter(Boolean).length;
      if (set > 0 && set < credentials.length) {
        context.addIssue({
          code: 'custom',
          message: `${name} needs all of its credentials, or none`,
          path: [name],
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export const ENV = Symbol('ENV');

export const loadEnv = (source: NodeJS.ProcessEnv = process.env): Env => {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${problems}`);
  }
  return parsed.data;
};
