import { apiKey } from '@better-auth/api-key';
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { organization } from 'better-auth/plugins/organization';
import type { Redis } from 'ioredis';
import { incrementWithExpiry } from '../../common/cache/valkey.module.js';
import type { Db } from '../../common/db/db.js';
import * as schema from '../../common/db/schema/index.js';
import type { MailMessage } from '../../common/mail/mail.service.js';
import type { Env } from '../../config/env.js';
import type { AuditEventInput } from '../audit/audit.types.js';
import { CLIENT_IP_HEADER } from './fastify-bridge.js';

/** Injection token for the auth instance. */
export const AUTH = Symbol('AUTH');

export const API_KEY_PREFIX = 'kt_';

type SecondaryStorage = NonNullable<BetterAuthOptions['secondaryStorage']>;

export function valkeyStorage(client: Redis): SecondaryStorage {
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

export interface AuthDeps {
  env: Pick<Env, 'NODE_ENV' | 'API_URL' | 'WEB_URL' | 'BETTER_AUTH_SECRET'>;
  db: Db;
  storage: SecondaryStorage;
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
      apiKey({ references: 'organization', defaultPrefix: API_KEY_PREFIX, rateLimit: { enabled: false } }),
    ],
    hooks: {
      // API keys are managed only through /v1/api-keys, which enforces org roles and writes the audit trail.
      // Server-side calls (no HTTP request) still reach these endpoints.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path.startsWith('/api-key/') && ctx.request) throw new APIError('NOT_FOUND');
      }),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
