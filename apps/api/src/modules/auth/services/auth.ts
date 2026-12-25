import { apiKey } from '@better-auth/api-key';
import { passkey } from '@better-auth/passkey';
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { and, asc, eq } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import {
  AUDIT_ACTOR_TYPE,
  AUTH_ERROR,
  MAX_PERSON_NAME,
  MIN_PASSWORD_LENGTH,
  SIGN_IN_CODE_LENGTH,
} from '@kataar/shared';
import type { AuditEventInput } from '@/common/audit/audit.types.js';
import { incrementWithExpiry } from '@/common/cache/valkey.module.js';
import { ENVIRONMENT } from '@/common/constants/environment.js';
import type { Db } from '@/common/db/db.js';
import * as schema from '@/common/db/schema/index.js';
import type { MailMessage } from '@/common/mail/mail.service.js';
import type { Env } from '@/config/env.js';
import { CLIENT_IP_HEADER } from '@/modules/auth/helpers/fastify-bridge.js';
import {
  brokenIdIn,
  CHANGE_PASSWORD_PATH,
  LEAVE_PATH,
  MAILING_ROUTES,
  OPEN_ROUTES,
  CODE_FOR_SIGN_IN,
  SEND_CODE_PATH,
} from '@/modules/auth/helpers/open-routes.js';
import { memberRemoved, organizationPlugin } from '@/modules/auth/services/organization-plugin.js';

/** Injection token for the auth instance. */
export const AUTH = Symbol('AUTH');

export const API_KEY_PREFIX = 'kt_';

type SecondaryStorage = NonNullable<BetterAuthOptions['secondaryStorage']>;

export const valkeyStorage = (client: Redis): AuthDeps['storage'] => {
  return {
    get: (key) => client.get(key),
    getAndDelete: (key) => client.getdel(key),
    increment: (key, ttl) => incrementWithExpiry(client, key, ttl),
    set: async (key, value, ttl) => {
      if (ttl) {
        await client.set(key, value, 'EX', ttl);
      } else {
        await client.set(key, value);
      }
    },
    delete: async (key) => {
      await client.del(key);
    },
  };
};

/** Mails of one kind to one address, whoever asks for them. For sign-in codes it is also what bounds guessing. */
const MAIL_LIMIT = { max: 5, windowSeconds: 600 };

export interface AuthDeps {
  env: Pick<Env, 'NODE_ENV' | 'API_URL' | 'WEB_URL' | 'BETTER_AUTH_SECRET'>;
  db: Db;
  storage: SecondaryStorage & Required<Pick<SecondaryStorage, 'increment'>>;
  sendMail: (message: MailMessage) => Promise<void>;
  audit: (orgId: string, event: AuditEventInput) => Promise<void>;
  /** An organization has another name than the one Kataar may have said yes to. */
  renamed: (orgId: string) => Promise<void>;
}

export const createAuth = ({ env, db, storage, sendMail, audit, renamed }: AuthDeps) => {
  const mailPasswordChanged = (email: string) =>
    sendMail({
      to: email,
      subject: 'Your Kataar password was changed',
      text: `Your password was changed just now. If that was you, there is nothing to do.\nIf it was not you, choose a new one now:\n${env.WEB_URL}/forgot-password`,
    });

  return betterAuth({
    appName: 'Kataar',
    baseURL: env.API_URL,
    basePath: '/v1/auth',
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.WEB_URL],
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    secondaryStorage: storage,
    // Valkey is a cache; Postgres stays the source of truth so sessions survive a cache flush and can be audited.
    session: { storeSessionInDatabase: true },
    // Sign-in and sign-up attempts are throttled per client; off in tests, which sign up many users from one address.
    rateLimit: { enabled: env.NODE_ENV !== ENVIRONMENT.TEST, storage: 'secondary-storage' },
    advanced: {
      database: { generateId: 'uuid' },
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
      // Mail goes out after the answer, or waiting for it would show who has an account. The library logs failures.
      backgroundTasks: { handler: () => undefined },
    },
    databaseHooks: {
      session: {
        create: {
          // ponytail: the organization they joined first; remember the last one used when people belong to several.
          before: async (session) => {
            const [first] = await db
              .select({ id: schema.member.organizationId })
              .from(schema.member)
              .where(eq(schema.member.userId, session.userId))
              .orderBy(asc(schema.member.createdAt))
              .limit(1);
            return { data: { ...session, activeOrganizationId: first?.id ?? null } };
          },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      // An account starts with an emailed code; a password is added to it later, through a mailed link.
      disableSignUp: true,
      requireEmailVerification: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      revokeSessionsOnPasswordReset: true,
      // The token follows a #, which browsers never send to a server, so it stays out of logs and Referer headers.
      sendResetPassword: ({ user, token }) =>
        sendMail({
          to: user.email,
          subject: 'Choose a new Kataar password',
          text: `Choose a new password:\n${env.WEB_URL}/reset-password#token=${token}\n\nThe link works once, for an hour. If you did not ask for it, ignore this email.`,
        }),
      onPasswordReset: ({ user }) => mailPasswordChanged(user.email),
    },
    plugins: [
      organizationPlugin({
        webUrl: env.WEB_URL,
        sendMail,
        audit,
        renamed,
        roleOf: async (userId, orgId) => {
          const [found] = await db
            .select({ role: schema.member.role })
            .from(schema.member)
            .where(and(eq(schema.member.userId, userId), eq(schema.member.organizationId, orgId)));
          return found?.role;
        },
      }),
      emailOTP({
        // Organizers can sign in this way too, so the code must hold up as well as their password: 8 digits, 3 guesses
        // per code and MAIL_LIMIT codes make 1 chance in 46,000 for a whole day of guessing at one mailbox.
        otpLength: SIGN_IN_CODE_LENGTH,
        expiresIn: 600,
        allowedAttempts: 3,
        storeOTP: 'hashed',
        // Per client address. Generous, because a campus or mobile network shares one; MAIL_LIMIT protects each mailbox.
        rateLimit: { window: 60, max: 60 },
        sendVerificationOTP: ({ email, otp }) =>
          sendMail({
            to: email,
            subject: 'Your Kataar sign-in code',
            text: `Your sign-in code is ${otp}. It works once, for 10 minutes.\nIf you did not ask for it, ignore this email. Do not give the code to anyone, also not to us.`,
          }),
      }),
      // Lets a buyer who has signed in once skip the emailed code. Bound to the storefront's host, so it cannot be phished.
      passkey({
        rpID: new URL(env.WEB_URL).hostname,
        rpName: 'Kataar',
        origin: new URL(env.WEB_URL).origin,
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      }),
      apiKey({
        references: 'organization',
        defaultPrefix: API_KEY_PREFIX,
        rateLimit: { enabled: false },
      }),
    ],
    hooks: {
      // Server-side calls (no HTTP request) reach every endpoint.
      before: createAuthMiddleware(async (ctx) => {
        if (!ctx.request) {
          return;
        }
        if (!OPEN_ROUTES.has(ctx.path)) {
          throw new APIError('NOT_FOUND');
        }

        const broken = brokenIdIn({ ...ctx.query, ...ctx.body });
        if (broken) {
          throw new APIError('BAD_REQUEST', {
            code: AUTH_ERROR.ID_NOT_VALID,
            message: `${broken} must be a UUID`,
          });
        }

        const { email, name, type } = (ctx.body ?? {}) as {
          email?: unknown;
          name?: unknown;
          type?: unknown;
        };
        // One-time codes are only for signing in: they must not be able to replace a password or an address.
        if (ctx.path === SEND_CODE_PATH && type !== CODE_FOR_SIGN_IN) {
          throw new APIError('NOT_FOUND');
        }
        if (typeof name === 'string' && name.length > MAX_PERSON_NAME) {
          throw new APIError('BAD_REQUEST', {
            code: 'NAME_NOT_ALLOWED',
            message: `Use a name of up to ${MAX_PERSON_NAME} characters`,
          });
        }
        if (!MAILING_ROUTES.has(ctx.path) || typeof email !== 'string') {
          return;
        } // the route's own validation refuses the rest
        // The library limits each client address; this limits each mailbox, whatever addresses the requests come from.
        const mails = await storage.increment(
          `mail:${ctx.path}:${email.trim().toLowerCase()}`,
          MAIL_LIMIT.windowSeconds,
        );
        if (mails > MAIL_LIMIT.max) {
          throw new APIError('TOO_MANY_REQUESTS', {
            message:
              'We have already sent several emails to this address. Look in your spam folder, or ask again in 10 minutes.',
          });
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        const { returned, session } = ctx.context;
        if (returned instanceof APIError) {
          return;
        }
        switch (ctx.path) {
          case CHANGE_PASSWORD_PATH:
            if (session) {
              await mailPasswordChanged(session.user.email);
            }
            break;
          case LEAVE_PATH: {
            // The library has a hook for being removed, but none for leaving. It answers with the membership that ended.
            const { id, organizationId, userId } = returned as {
              id: string;
              organizationId: string;
              userId: string;
            };
            await audit(
              organizationId,
              memberRemoved({ type: AUDIT_ACTOR_TYPE.USER, id: userId }, id, userId),
            );
            break;
          }
        }
      }),
    },
  });
};

export type Auth = ReturnType<typeof createAuth>;
