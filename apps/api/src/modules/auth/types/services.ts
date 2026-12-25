import type { BetterAuthOptions } from 'better-auth';
import type { PRINCIPAL_KIND } from '@/common/constants/principal.js';
import type { AuditEventInput } from '@/common/types/audit.js';
import type { Db } from '@/common/types/db.js';
import type { MailMessage } from '@/common/types/mail.js';
import type { Principal } from '@/common/types/principal.js';
import type { Env } from '@/config/env.js';

export interface Deps {
  webUrl: string;
  sendMail: (message: MailMessage) => Promise<void>;
  audit: (orgId: string, event: AuditEventInput) => Promise<void>;
  renamed: (orgId: string) => Promise<void>;
  /** Undefined when they are not a member. */
  roleOf: (userId: string, orgId: string) => Promise<string | undefined>;
}

export type SecondaryStorage = NonNullable<BetterAuthOptions['secondaryStorage']>;

export interface AuthDeps {
  env: Pick<Env, 'NODE_ENV' | 'API_URL' | 'WEB_URL' | 'BETTER_AUTH_SECRET'>;
  db: Db;
  storage: SecondaryStorage & Required<Pick<SecondaryStorage, 'increment'>>;
  sendMail: (message: MailMessage) => Promise<void>;
  audit: (orgId: string, event: AuditEventInput) => Promise<void>;
  /** An organization has another name than the one Kataar may have said yes to. */
  renamed: (orgId: string) => Promise<void>;
}

export interface VerifiedKey {
  keyId: string;
  orgId: string;
}

export type UserPrincipal = Extract<Principal, { kind: typeof PRINCIPAL_KIND.USER }>;
