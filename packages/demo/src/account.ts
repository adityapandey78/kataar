import {
  AUDIT_ACTIONS,
  AUDIT_KIND,
  type AuditLog,
  DAY_MS,
  DEFAULT_PREFERENCES,
  HOUR_CYCLES,
  type Json,
  NOT_SALES,
  THEMES,
} from '@kataar/shared';
import { DEMO_ERROR, type Side, SIDE_COOKIE } from './constants/demo.ts';
import { Refusal } from './helpers/refusal.ts';
import { recorded } from './organizer/recorded.ts';
import { answerTo } from './recording.ts';
import type { Person } from './types/account.ts';
import type { Answer, Question } from './types/question.ts';

/** Not from a list: browsers write some of them differently, such as Kolkata and Calcutta. */
const isTimeZone = (value: unknown): value is string => {
  try {
    return typeof value === 'string' && Boolean(new Intl.DateTimeFormat('en', { timeZone: value }));
  } catch {
    return false;
  }
};

const personOn = (side: Side) => answerTo(side, '/v1/account') as Person;

/** For everything that belongs to somebody. */
export const assertSignedIn = ({ side }: Pick<Question, 'side'>): Side => {
  if (side === null) {
    throw new Refusal(401, DEMO_ERROR.SIGNED_OUT, 'You are signed out');
  }
  return side;
};

export const account: Answer = (question) => {
  const person = personOn(assertSignedIn(question));
  return { ...person, preferences: question.visit.preferences ?? person.preferences };
};

export const savePreferences: Answer = (question) => {
  assertSignedIn(question);
  const { theme, hourCycle, timezone } = (question.body ?? {}) as Record<string, unknown>;
  question.visit = {
    ...question.visit,
    preferences: {
      theme: THEMES.find((known) => known === theme) ?? DEFAULT_PREFERENCES.theme,
      hourCycle: HOUR_CYCLES.find((known) => known === hourCycle) ?? DEFAULT_PREFERENCES.hourCycle,
      timezone: isTimeZone(timezone) ? timezone : null,
    },
  };
};

const sessionOf = (side: Side, now: Date) => {
  const { user } = personOn(side);
  return {
    id: 'demo',
    token: 'demo',
    userId: user.id,
    userAgent: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + DAY_MS).toISOString(),
  };
};

/** Null: signed out. That is how the library says it. */
export const session: Answer = ({ side, now }) =>
  side && {
    session: sessionOf(side, now),
    user: { ...personOn(side).user, emailVerified: true, image: null },
  };

export const sessions: Answer = (question) => [sessionOf(assertSignedIn(question), question.now)];

export const activity: Answer = (question): Json<AuditLog> => {
  const { query } = question;
  const { data } = recorded<Json<AuditLog>>(question, '/v1/audit-events');
  const kind = query.get('kind');
  const actor = query.get('actor');
  const kindOf = (action: string) =>
    Object.values(AUDIT_KIND).find((of) => AUDIT_ACTIONS[of].some((known) => known === action));
  const isAsked = (action: string) => {
    if (kind === null) {
      return true;
    }
    return kind === NOT_SALES ? kindOf(action) !== AUDIT_KIND.SALES : kindOf(action) === kind;
  };
  return {
    data: data.filter(
      ({ action, actor: { id, type } }) =>
        isAsked(action) && (actor === null || actor === id || actor === type),
    ),
    nextCursor: null,
  };
};

export const signOut: Answer = () =>
  new Response(null, {
    status: 204,
    headers: { 'set-cookie': `${SIDE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly` },
  });
