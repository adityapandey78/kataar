import {
  AUDIT_ACTOR_TYPE,
  AUDIT_TARGET_TYPE,
  type AuditAction,
  isOrgRole,
  referenceOf,
} from '@kataar/shared';
import { CURRENCY } from '@/common/constants/currency';
import { ROLES } from '@/common/constants/roles';
import { ROUTE } from '@/common/constants/routes';
import { addDays, todayIn } from '@/common/helpers/calendar';
import { formatDay, formatMoney } from '@/common/helpers/format';
import { ACTIVITY_SENTENCES } from '@/modules/settings/helpers/activity-sentences';
import type { ActivityFacts, LinkedName, Sentence } from '@/modules/settings/types/helpers';
import type { ActivityEntry } from '@/modules/settings/types/services';

/** What is gone, or never had a name, is told apart by the end of its id. */
const nameFromId = (kind: string, id: string): string =>
  `${kind.replaceAll('_', ' ')} ${referenceOf(id)}`;

export const getActorName = ({ actor }: ActivityEntry): string => {
  switch (actor.type) {
    case AUDIT_ACTOR_TYPE.USER:
      return actor.name ?? nameFromId('person', actor.id ?? '');
    case AUDIT_ACTOR_TYPE.API_KEY:
      return actor.name ? `API key ${actor.name}` : nameFromId('API key', actor.id ?? '');
    case AUDIT_ACTOR_TYPE.SYSTEM:
      return 'Kataar';
  }
};

export const activitySentence = (entry: ActivityEntry): Sentence =>
  isKnownAction(entry.action) ? ACTIVITY_SENTENCES[entry.action](toFacts(entry)) : [entry.action];

/** The API may already send one from a newer version. */
const isKnownAction = (action: string): action is AuditAction =>
  Object.hasOwn(ACTIVITY_SENTENCES, action);

const toFacts = ({ actor, target, metadata }: ActivityEntry): ActivityFacts => {
  const text = (key: string) => (typeof metadata[key] === 'string' ? metadata[key] : '');
  const count = (key: string) => (typeof metadata[key] === 'number' ? metadata[key] : 0);
  return {
    target: toLinkedTarget(target),
    details: metadata,
    isAboutSelf: actor.id !== null && actor.id === text('userId'),
    text,
    count,
    named: (key) => ({ name: text(key) }),
    role: (key) => {
      const role = text(key);
      return isOrgRole(role) ? ROLES[role].name : role;
    },
    money: (key = 'amountMinor') => formatMoney(count(key), text('currency') || CURRENCY),
  };
};

const toLinkedTarget = (target: ActivityEntry['target']): LinkedName => {
  if (!target) {
    return { name: '' };
  }
  const { type, id, name, orderId } = target;
  if (name === null) {
    return { name: nameFromId(type, id) };
  }
  if (orderId) {
    return { name, href: `${ROUTE.ORDERS}/${orderId}` };
  }
  switch (type) {
    case AUDIT_TARGET_TYPE.EVENT:
      return { name, href: `${ROUTE.EVENTS}/${id}` };
    case AUDIT_TARGET_TYPE.MEMBER:
      return { name, href: ROUTE.TEAM };
    default:
      return { name };
  }
};

/** "Today", "Yesterday", "Sat 10 Jan 2027" */
export const formatDayHeading = (iso: string, timeZone: string, now: number): string => {
  const day = todayIn(timeZone, Date.parse(iso));
  const today = todayIn(timeZone, now);
  if (day === today) {
    return 'Today';
  }
  if (day === addDays(today, -1)) {
    return 'Yesterday';
  }
  return `${formatDay(iso, timeZone)} ${day.slice(0, 4)}`;
};
