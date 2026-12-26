import { apiKey } from '@better-auth/api-key';
import { passkey } from '@better-auth/passkey';
import { Logger } from '@nestjs/common';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { and, asc, eq } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { MIN_PASSWORD_LENGTH, SIGN_IN_CODE_LENGTH } from '@kataar/shared';
import { assertConnected, incrementWithExpiry } from '@/common/cache/valkey.module.js';
import { ENVIRONMENT } from '@/common/constants/environment.js';
import * as schema from '@/common/db/schema/index.js';
import { describeError } from '@/common/errors/describe-error.js';
import type { Db } from '@/common/types/db.js';
import { CLIENT_IP_HEADER } from '@/modules/auth/helpers/fastify-bridge.js';
import {
  passwordChangedMail,
  resetPasswordMail,
  signInCodeMail,
} from '@/modules/auth/helpers/mails.js';
import { GET_SESSION_PATH } from '@/modules/auth/helpers/open-routes.js';
import { afterRequest, beforeRequest } from '@/modules/auth/services/auth-hooks.js';
import { organizationPlugin } from '@/modules/auth/services/organization-plugin.js';
import type { AuthDeps } from '@/modules/auth/types/services.js';

export const AUTH = Symbol('AUTH');

export const API_KEY_PREFIX = 'kt_';

const logger = new Logger('Auth');

/** The library keeps a session under its token alone, and everything else under a key with a name in front. */
const SESSION_TOKEN = /^[A-Za-z0-9]{32}$/;

export const createValkeyStorage = (client: Redis): AuthDeps['storage'] => ({
  get: async (key) => {
    try {
      assertConnected(client);
      return await client.get(key);
    } catch (error) {
      if (!SESSION_TOKEN.test(key)) {
        throw error;
      }
      // Without an answer the library asks Postgres, which has every session. It has nothing else that is kept here.
      logger.warn(`Session not looked up in Valkey: ${describeError(error)}`);
      return null;
    }
  },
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
});

export const createAuth = ({ env, db, storage, sendMail, recordAudit, onRenamed }: AuthDeps) =>
  betterAuth({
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
    rateLimit: {
      enabled: env.NODE_ENV !== ENVIRONMENT.TEST,
      storage: 'secondary-storage',
      // It counts in Valkey and fails without. Asking who is signed in must not, and our own limit counts it already.
      customRules: { [GET_SESSION_PATH]: false },
    },
    advanced: {
      database: { generateId: 'uuid' },
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
      // Mail goes out after the answer, or waiting for it would show who has an account. The library logs failures.
      backgroundTasks: { handler: () => undefined },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const activeOrganizationId = await findFirstOrganization(db, session.userId);
            return { data: { ...session, activeOrganizationId } };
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
      sendResetPassword: ({ user, token }) =>
        sendMail(resetPasswordMail(env.WEB_URL, user.email, token)),
      onPasswordReset: ({ user }) => sendMail(passwordChangedMail(env.WEB_URL, user.email)),
    },
    plugins: [
      organizationPlugin({
        webUrl: env.WEB_URL,
        sendMail,
        recordAudit,
        onRenamed,
        findRole: (userId, orgId) => findRole(db, userId, orgId),
      }),
      signInCodes(sendMail),
      passkeys(env.WEB_URL),
      apiKey({
        references: 'organization',
        defaultPrefix: API_KEY_PREFIX,
        rateLimit: { enabled: false },
      }),
    ],
    hooks: {
      before: beforeRequest(storage),
      after: afterRequest({ env, sendMail, recordAudit }),
    },
  });

export type Auth = ReturnType<typeof createAuth>;

/**
 * Organizers can sign in this way too, so the code must hold up as well as their password: 8 digits, 3 guesses per code
 * and MAIL_LIMIT codes make 1 chance in 46,000 for a whole day of guessing at one mailbox.
 */
const signInCodes = (sendMail: AuthDeps['sendMail']) =>
  emailOTP({
    otpLength: SIGN_IN_CODE_LENGTH,
    expiresIn: 600,
    allowedAttempts: 3,
    storeOTP: 'hashed',
    // Per client address. Generous, because a campus or mobile network shares one; MAIL_LIMIT protects each mailbox.
    rateLimit: { window: 60, max: 60 },
    sendVerificationOTP: ({ email, otp }) => sendMail(signInCodeMail(email, otp)),
  });

/** Lets a buyer who has signed in once skip the emailed code. Bound to the storefront's host, so it cannot be phished. */
const passkeys = (webUrl: string) =>
  passkey({
    rpID: new URL(webUrl).hostname,
    rpName: 'Kataar',
    origin: new URL(webUrl).origin,
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });

// ponytail: the organization they joined first; remember the last one used when people belong to several.
const findFirstOrganization = async (db: Db, userId: string): Promise<string | null> => {
  const [first] = await db
    .select({ id: schema.member.organizationId })
    .from(schema.member)
    .where(eq(schema.member.userId, userId))
    .orderBy(asc(schema.member.createdAt))
    .limit(1);
  return first?.id ?? null;
};

const findRole = async (db: Db, userId: string, orgId: string): Promise<string | undefined> => {
  const [membership] = await db
    .select({ role: schema.member.role })
    .from(schema.member)
    .where(and(eq(schema.member.userId, userId), eq(schema.member.organizationId, orgId)));
  return membership?.role;
};
