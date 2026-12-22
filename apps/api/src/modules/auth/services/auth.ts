import { apiKey } from '@better-auth/api-key';
import { passkey } from '@better-auth/passkey';
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { organization } from 'better-auth/plugins/organization';
import type { Redis } from 'ioredis';
import { SIGN_IN_CODE_LENGTH } from '@kataar/shared';
import type { AuditEventInput } from '@/common/audit/audit.types.js';
import { incrementWithExpiry } from '@/common/cache/valkey.module.js';
import type { Db } from '@/common/db/db.js';
import * as schema from '@/common/db/schema/index.js';
import type { MailMessage } from '@/common/mail/mail.service.js';
import type { Env } from '@/config/env.js';
import { CLIENT_IP_HEADER } from '@/modules/auth/helpers/fastify-bridge.js';

/** Injection token for the auth instance. */
export const AUTH = Symbol('AUTH');

export const API_KEY_PREFIX = 'kt_';

type SecondaryStorage = NonNullable<BetterAuthOptions['secondaryStorage']>;

export function valkeyStorage(client: Redis): AuthDeps['storage'] {
  return {
    get: (key) => client.get(key),
    getAndDelete: (key) => client.getdel(key),
    increment: (key, ttl) => incrementWithExpiry(client, key, ttl),
    set: async (key, value, ttl) => {
      if (ttl) await client.set(key, value, 'EX', ttl);
      else await client.set(key, value);
    },
    delete: async (key) => {
      await client.del(key);
    },
  };
}

/** Buyers use one-time codes only to sign in; the plugin's other routes (password reset, email change) stay closed. */
const SEND_CODE_PATH = '/email-otp/send-verification-otp';
const CODE_ROUTES = new Set([SEND_CODE_PATH, '/sign-in/email-otp']);
const CODE_LIMIT = { max: 5, windowSeconds: 600 };

export interface AuthDeps {
  env: Pick<Env, 'NODE_ENV' | 'API_URL' | 'WEB_URL' | 'BETTER_AUTH_SECRET'>;
  db: Db;
  storage: SecondaryStorage & Required<Pick<SecondaryStorage, 'increment'>>;
  sendMail: (message: MailMessage) => Promise<void>;
  audit: (orgId: string, event: AuditEventInput) => Promise<void>;
}

export function createAuth({ env, db, storage, sendMail, audit }: AuthDeps) {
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
    rateLimit: { enabled: env.NODE_ENV !== 'test', storage: 'secondary-storage' },
    advanced: { database: { generateId: 'uuid' }, ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] } },
    emailAndPassword: { enabled: true, requireEmailVerification: true, minPasswordLength: 12 },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: ({ user, url }) =>
        sendMail({ to: user.email, subject: 'Verify your Kataar email', text: `Confirm your email address: ${url}` }),
    },
    plugins: [
      organization({
        sendInvitationEmail: ({ email, organization: org, inviter, id }) =>
          sendMail({
            to: email,
            subject: `Join ${org.name} on Kataar`,
            text: `${inviter.user.name} invited you to ${org.name}. Accept: ${env.WEB_URL}/invitations/${id}`,
          }),
        organizationHooks: {
          afterCreateOrganization: ({ organization: org, user }) =>
            audit(org.id, {
              actor: { type: 'user', id: user.id },
              action: 'organization.created',
              target: { type: 'organization', id: org.id },
            }),
          afterAddMember: ({ member, organization: org }) =>
            audit(org.id, {
              actor: { type: 'system' },
              action: 'member.added',
              target: { type: 'member', id: member.id },
              metadata: { userId: member.userId, role: member.role },
            }),
          afterRemoveMember: ({ member, organization: org }) =>
            audit(org.id, {
              actor: { type: 'system' },
              action: 'member.removed',
              target: { type: 'member', id: member.id },
              metadata: { userId: member.userId },
            }),
          afterUpdateMemberRole: ({ member, previousRole, organization: org }) =>
            audit(org.id, {
              actor: { type: 'system' },
              action: 'member.role_updated',
              target: { type: 'member', id: member.id },
              metadata: { from: previousRole, to: member.role },
            }),
          afterCreateInvitation: ({ invitation, inviter, organization: org }) =>
            audit(org.id, {
              actor: { type: 'user', id: inviter.id },
              action: 'invitation.created',
              target: { type: 'invitation', id: invitation.id },
              metadata: { email: invitation.email, role: invitation.role },
            }),
        },
      }),
      emailOTP({
        // Organizers can sign in this way too, so the code must hold up as well as their password: 8 digits, 3 guesses
        // per code and CODE_LIMIT codes make 1 chance in 46,000 for a whole day of guessing at one mailbox.
        otpLength: SIGN_IN_CODE_LENGTH,
        expiresIn: 600,
        allowedAttempts: 3,
        storeOTP: 'hashed',
        // Per client address. Generous, because a campus or mobile network shares one; CODE_LIMIT protects each mailbox.
        rateLimit: { window: 60, max: 60 },
        sendVerificationOTP: ({ email, otp }) =>
          sendMail({ to: email, subject: 'Your Kataar sign-in code', text: `Your sign-in code is ${otp}. It works once and expires in 10 minutes.` }),
      }),
      // Lets a buyer who has signed in once skip the emailed code. Bound to the storefront's host, so it cannot be phished.
      passkey({
        rpID: new URL(env.WEB_URL).hostname,
        rpName: 'Kataar',
        origin: new URL(env.WEB_URL).origin,
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      }),
      apiKey({ references: 'organization', defaultPrefix: API_KEY_PREFIX, rateLimit: { enabled: false } }),
    ],
    hooks: {
      // API keys are managed only through /v1/api-keys, which enforces org roles and writes the audit trail.
      // Server-side calls (no HTTP request) still reach these endpoints.
      before: createAuthMiddleware(async (ctx) => {
        if (!ctx.request) return;
        if (ctx.path.startsWith('/api-key/')) throw new APIError('NOT_FOUND');
        if (ctx.path.includes('email-otp') && !CODE_ROUTES.has(ctx.path)) throw new APIError('NOT_FOUND');
        if (ctx.path !== SEND_CODE_PATH) return;

        const { email, type } = (ctx.body ?? {}) as { email?: unknown; type?: unknown };
        if (type !== 'sign-in') throw new APIError('NOT_FOUND');
        if (typeof email !== 'string') return; // refused by the route's own validation
        // The library limits each client address; this limits each mailbox, whatever addresses the requests come from,
        // which bounds both unwanted mail and guesses.
        const sent = await storage.increment(`signin-code:${email.trim().toLowerCase()}`, CODE_LIMIT.windowSeconds);
        if (sent > CODE_LIMIT.max) throw new APIError('TOO_MANY_REQUESTS', { message: 'Too many codes sent to this address; try again in 10 minutes' });
      }),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
