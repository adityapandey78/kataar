import {
  AUDIT_ACTION,
  AUDIT_ACTOR_TYPE,
  AUDIT_TARGET_TYPE,
  type AuditAction,
  isOrgRole,
  PAID_BY_OPTIONS,
  type PaidBy,
  referenceOf,
} from '@kataar/shared';
import { ROLES } from '@/common/constants/roles';
import { ageInWords } from '@/common/helpers/age';
import { addDays, todayIn } from '@/common/helpers/calendar';
import { formatDay, formatDayTime, formatMoney, plural } from '@/common/helpers/format';
import { PAID_BY_NAMES } from '@/common/helpers/order-words';
import type { Entry } from '@/modules/settings/services/activity-api';

/** A name in a sentence, which may lead somewhere. */
export interface Named {
  name: string;
  href?: string;
}
type Sentence = (string | Named)[];

const isPaidBy = (way: string): way is PaidBy =>
  (PAID_BY_OPTIONS as readonly string[]).includes(way);

/** What is gone, or never had a name, is told apart by the end of its id. */
const nameless = (kind: string, id: string): Named => ({
  name: `${kind.replaceAll('_', ' ')} ${referenceOf(id)}`,
});

export const whoDid = ({ actor }: Entry): string => {
  switch (actor.type) {
    case AUDIT_ACTOR_TYPE.USER:
      return actor.name ?? nameless('person', actor.id ?? '').name;
    case AUDIT_ACTOR_TYPE.API_KEY:
      return actor.name ? `API key ${actor.name}` : nameless('API key', actor.id ?? '').name;
    case AUDIT_ACTOR_TYPE.SYSTEM:
      return 'Kataar';
  }
};

/** What was done, to stand after the name of who did it. */
export const whatWasDone = (entry: Entry): Sentence => {
  const { action, actor, metadata } = entry;
  const said = (key: string): string => (typeof metadata[key] === 'string' ? metadata[key] : '');
  const counted = (key: string): number => (typeof metadata[key] === 'number' ? metadata[key] : 0);
  const word = (key: string): Named => ({ name: said(key) });
  const role = (key: string) =>
    isOrgRole(said(key)) ? ROLES[said(key) as keyof typeof ROLES].name : said(key);
  const money = (key = 'amountMinor') => formatMoney(counted(key), said('currency') || 'INR');
  const target = targetOf(entry);
  const way = said('paidBy');
  const itself = actor.id !== null && actor.id === said('userId');

  // Every action has its case, or the typecheck fails; the address may still bring one from a newer version
  switch (action as AuditAction) {
    case AUDIT_ACTION.EVENT_CREATED:
      return ['created ', target];
    case AUDIT_ACTION.EVENT_UPDATED:
      return ['changed the draft of ', target];
    case AUDIT_ACTION.EVENT_DELETED:
      return ['deleted the draft of ', word('name')];
    case AUDIT_ACTION.EVENT_PUBLISHED:
      return ['put ', target, ' on sale'];
    case AUDIT_ACTION.EVENT_SALES_CLOSED:
      return ['closed sales for ', target];
    case AUDIT_ACTION.EVENT_SALES_REOPENED:
      return ['reopened sales for ', target];
    case AUDIT_ACTION.EVENT_OPENING_CHANGED:
      return ['changed when sales open for ', target];
    case AUDIT_ACTION.EVENT_BATCHES_CHANGED:
      return ['changed the batches of ', target];
    case AUDIT_ACTION.EVENT_DESCRIPTION_CHANGED:
      return ['changed the description of ', target];
    case AUDIT_ACTION.EVENT_POSTER_CHANGED:
      return [
        metadata.pictureId ? 'changed the poster of ' : 'took the picture off the poster of ',
        target,
      ];
    case AUDIT_ACTION.EVENT_PEOPLE_CHANGED:
      return metadata.pictureId === null
        ? ['took a picture next to a name off ', target]
        : ['changed who is on stage or supports ', target];
    case AUDIT_ACTION.EVENT_VIDEO_CHANGED:
      return [metadata.videoId ? 'changed the video of ' : 'took the video away from ', target];
    case AUDIT_ACTION.GREETING_ASKED:
      return ['made a link for a greeting from ', word('performer')];
    case AUDIT_ACTION.GREETING_ARRIVED:
      return ['received a greeting from ', word('performer')];
    case AUDIT_ACTION.GREETING_CHANGED:
      return [
        metadata.shown ? 'showed buyers the greeting from ' : 'hid the greeting from ',
        word('performer'),
      ];
    case AUDIT_ACTION.GREETING_REMOVED:
      return ['removed the greeting from ', word('performer'), ', or its link'];
    case AUDIT_ACTION.EVENT_TYPE_CHANGED:
      return ['changed what ', target, ' is'];
    case AUDIT_ACTION.EVENT_EXPLORE_CHANGED:
      return metadata.onExplore ? ['let Explore show ', target] : ['took ', target, ' off Explore'];
    case AUDIT_ACTION.EVENT_TAKEN_OFF_EXPLORE:
      return ['took ', target, ` off Explore. ${said('reason')}`];
    case AUDIT_ACTION.EVENT_BACK_ON_EXPLORE:
      return ['put ', target, ' back on Explore'];
    case AUDIT_ACTION.EVENT_SALES_STOPPED:
      return ['stopped the sales of ', target, `. ${said('reason')}`];
    case AUDIT_ACTION.EVENT_STOP_LIFTED:
      return ['ended the stop of ', target];
    case AUDIT_ACTION.EVENT_CANCELLED:
      return ['cancelled ', target];
    case AUDIT_ACTION.ORGANIZATION_CHECKED:
      return ['checked the store. Explore shows its events'];
    case AUDIT_ACTION.ORGANIZATION_CHECK_OPEN:
      return [`could not finish checking the store. ${said('reason')}`];
    case AUDIT_ACTION.EVENT_END_SAID:
      return metadata.endsAt === metadata.endsAtBefore
        ? ['said that ', target, ' ends when we guessed']
        : ['said when ', target, ' ends'];
    case AUDIT_ACTION.EVENT_DATE_CHANGED:
      return [
        'moved ',
        target,
        ` from ${momentOf(said('startsAtBefore'))} to ${momentOf(said('startsAt'))}`,
      ];
    case AUDIT_ACTION.EVENT_PASS_FOLLOWED:
      return ['let ', target, ' reach one of its dates that was moved'];
    case AUDIT_ACTION.EVENT_RULES_CHANGED:
      return [
        'changed the age, the languages or the terms of ',
        target,
        metadata.minAgeBefore === metadata.minAge
          ? ''
          : `. Before: ${ageInWords(counted('minAgeBefore') || null)}`,
      ];
    case AUDIT_ACTION.EVENT_VISIT_CHANGED:
      return ['changed what visitors of ', target, ' have to know'];
    case AUDIT_ACTION.EVENT_PICKED:
      return ['picked ', target, ' for a list on Explore'];
    case AUDIT_ACTION.EVENT_UNPICKED:
      return ['took ', target, ' off the list of picks on Explore'];
    case AUDIT_ACTION.VENUE_CREATED:
      return ['added the venue ', target, `, ${plural(counted('capacity'), 'place')}`];
    case AUDIT_ACTION.VENUE_MAP_CHANGED:
      return ['changed the map of ', target];
    case AUDIT_ACTION.VENUE_PLACE_CHANGED:
      return ['changed the address or the gates of ', target];
    case AUDIT_ACTION.BOOKING_REFUNDED:
      return [`refunded ${money()} on order `, target];
    case AUDIT_ACTION.BOOKING_CANCELLED:
      return counted('amountMinor') > 0
        ? [`gave ${money()} back for a cancelled event, order `, target]
        : ['took back the tickets of a cancelled event, order ', target];
    case AUDIT_ACTION.BOOKING_RETURNED:
      return ['gave back order ', target, ', because the event was moved'];
    case AUDIT_ACTION.REFUND_RETRIED:
      return [`tried the refund of ${money()} on order `, target, ' again'];
    case AUDIT_ACTION.INVITATION_CREATED:
      return ['invited ', word('email'), ` as ${role('role')}`];
    case AUDIT_ACTION.INVITATION_CANCELLED:
      return ['cancelled the invitation for ', word('email')];
    case AUDIT_ACTION.MEMBER_ADDED:
      return itself ? [`joined as ${role('role')}`] : ['added ', target, ` as ${role('role')}`];
    case AUDIT_ACTION.MEMBER_ROLE_UPDATED:
      return ['changed ', target, ` from ${role('from')} to ${role('to')}`];
    case AUDIT_ACTION.MEMBER_REMOVED:
      return itself ? ['left the team'] : ['removed ', target];
    case AUDIT_ACTION.ORGANIZATION_CREATED:
      return ['opened the store'];
    case AUDIT_ACTION.ORGANIZATION_UPDATED:
      return ['renamed the organization to ', word('name')];
    case AUDIT_ACTION.ORGANIZATION_PROFILE_CHANGED:
      return ['changed what buyers read about who sells'];
    case AUDIT_ACTION.PAYOUT_CREATED:
      return ['made a ', { name: `payout of ${money()}`, href: '/dashboard/money/payouts' }];
    case AUDIT_ACTION.PAYOUT_FAILED:
      return [
        'could not send a ',
        { name: `payout of ${money()}`, href: '/dashboard/money/payouts' },
      ];
    case AUDIT_ACTION.PAYOUT_ACCOUNT_CREATED:
      return [`set up payouts to the account ending ${said('accountLast4')}`];
    case AUDIT_ACTION.PAYOUT_ACCOUNT_CHANGE_REQUESTED:
      return [`asked to change the bank account to the one ending ${said('accountLast4')}`];
    case AUDIT_ACTION.PAYOUT_ACCOUNT_CHANGED:
      return [`changed the bank account to the one ending ${said('accountLast4')}`];
    case AUDIT_ACTION.API_KEY_CREATED:
      return ['made the API key ', target];
    case AUDIT_ACTION.API_KEY_REVOKED:
      return ['revoked the API key ', target];
    case AUDIT_ACTION.WEBHOOK_CREATED:
      return ['added the webhook address ', word('host')];
    case AUDIT_ACTION.WEBHOOK_UPDATED:
      return ['changed the webhook address ', word('host')];
    case AUDIT_ACTION.WEBHOOK_REMOVED:
      return ['removed the webhook address ', word('host')];
    case AUDIT_ACTION.WEBHOOK_TURNED_ON:
      return ['turned the webhook address ', word('host'), ' on'];
    case AUDIT_ACTION.WEBHOOK_TURNED_OFF:
      return ['turned the webhook address ', word('host'), ' off'];
    case AUDIT_ACTION.ORDERS_DOWNLOADED:
      return [`downloaded the orders from ${dayOf(said('from'))} to ${dayOf(said('to'))}`];
    case AUDIT_ACTION.BOOKING_CREATED:
      return counted('totalMinor') > 0
        ? [`sold ${money('totalMinor')}, order `, target]
        : ['gave out free tickets, order ', target];
    case AUDIT_ACTION.BOOKING_TAKEN_BACK:
      return [
        'cancelled order ',
        target,
        counted('amountMinor') > 0
          ? `. To give back by hand: ${money()}${isPaidBy(way) ? ` (${PAID_BY_NAMES[way]})` : ''}`
          : '',
      ];
    default:
      return [action];
  }
};

/** Whoever reads it is in the office, and so is nearly every venue. */
const momentOf = (iso: string) => (iso ? formatDayTime(iso, 'Asia/Kolkata') : '');
const dayOf = (day: string) => (day ? formatDay(`${day}T00:00:00Z`, 'UTC') : '');

const targetOf = ({ target }: Entry): Named => {
  if (!target) {
    return { name: '' };
  }
  const { type, id, name, orderId } = target;
  if (name === null) {
    return nameless(type, id);
  }
  if (orderId) {
    return { name, href: `/dashboard/orders/${orderId}` };
  }
  switch (type) {
    case AUDIT_TARGET_TYPE.EVENT:
      return { name, href: `/dashboard/shows/${id}` };
    case AUDIT_TARGET_TYPE.MEMBER:
      return { name, href: '/dashboard/team' };
    default:
      return { name };
  }
};

/** The heading of a day in someone's own timezone: "Today", "Yesterday", "Sat 10 Jan 2027". */
export const dayHeading = (iso: string, timezone: string | null, now: number): string => {
  const zone = timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const day = todayIn(zone, Date.parse(iso));
  const today = todayIn(zone, now);
  if (day === today) {
    return 'Today';
  }
  return day === addDays(today, -1) ? 'Yesterday' : `${dayOf(day)} ${day.slice(0, 4)}`;
};
