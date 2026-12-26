import { APIError, createAuthMiddleware } from 'better-auth/api';
import { AUDIT_ACTOR_TYPE, AUTH_ERROR, MAX_PERSON_NAME } from '@kataar/shared';
import { passwordChangedMail } from '@/modules/auth/helpers/mails.js';
import {
  CHANGE_PASSWORD_PATH,
  CODE_FOR_SIGN_IN,
  findBrokenId,
  LEAVE_PATH,
  MAILING_ROUTES,
  OPEN_ROUTES,
  SEND_CODE_PATH,
} from '@/modules/auth/helpers/open-routes.js';
import { memberRemovedEvent } from '@/modules/auth/services/organization-plugin.js';
import type { AuthDeps } from '@/modules/auth/types/services.js';

/** Mails of one kind to one address, whoever asks for them. For sign-in codes it is also what bounds guessing. */
const MAIL_LIMIT = { max: 5, windowSeconds: 600 };

/** What we refuse before the auth library sees a request. */
export const beforeRequest = (storage: AuthDeps['storage']) =>
  createAuthMiddleware(async ({ request, path, query, body }) => {
    // Server-side calls (no HTTP request) reach every endpoint.
    if (!request) {
      return;
    }
    if (!OPEN_ROUTES.has(path)) {
      throw new APIError('NOT_FOUND');
    }
    assertWholeIds({ ...query, ...body });

    const { email, name, type } = (body ?? {}) as {
      email?: unknown;
      name?: unknown;
      type?: unknown;
    };
    // One-time codes are only for signing in: they must not be able to replace a password or an address.
    if (path === SEND_CODE_PATH && type !== CODE_FOR_SIGN_IN) {
      throw new APIError('NOT_FOUND');
    }
    if (typeof name === 'string' && name.length > MAX_PERSON_NAME) {
      throw new APIError('BAD_REQUEST', {
        code: 'NAME_NOT_ALLOWED',
        message: `Use a name of up to ${MAX_PERSON_NAME} characters`,
      });
    }
    // The route's own validation refuses an address that is no text
    if (MAILING_ROUTES.has(path) && typeof email === 'string') {
      await limitMails(storage, path, email);
    }
  });

/** What we do once the auth library has carried a request out. */
export const afterRequest = ({
  env,
  sendMail,
  recordAudit,
}: Pick<AuthDeps, 'env' | 'sendMail' | 'recordAudit'>) =>
  createAuthMiddleware(async ({ path, context: { returned, session } }) => {
    if (returned instanceof APIError) {
      return;
    }
    switch (path) {
      case CHANGE_PASSWORD_PATH:
        if (session) {
          await sendMail(passwordChangedMail(env.WEB_URL, session.user.email));
        }
        break;
      case LEAVE_PATH: {
        // The library has a hook for being removed, but none for leaving. It answers with the membership that ended.
        const { id, organizationId, userId } = returned as {
          id: string;
          organizationId: string;
          userId: string;
        };
        await recordAudit(
          organizationId,
          memberRemovedEvent({ type: AUDIT_ACTOR_TYPE.USER, id: userId }, id, userId),
        );
        break;
      }
    }
  });

const assertWholeIds = (sent: Record<string, unknown>): void => {
  const field = findBrokenId(sent);
  if (field) {
    throw new APIError('BAD_REQUEST', {
      code: AUTH_ERROR.ID_NOT_VALID,
      message: `${field} must be a UUID`,
    });
  }
};

/** The library limits each client address; this limits each mailbox, whatever addresses the requests come from. */
const limitMails = async (
  storage: AuthDeps['storage'],
  path: string,
  email: string,
): Promise<void> => {
  const mails = await storage.increment(
    `mail:${path}:${email.trim().toLowerCase()}`,
    MAIL_LIMIT.windowSeconds,
  );
  if (mails > MAIL_LIMIT.max) {
    throw new APIError('TOO_MANY_REQUESTS', {
      message:
        'We have already sent several emails to this address. Look in your spam folder, or ask again in 10 minutes.',
    });
  }
};
