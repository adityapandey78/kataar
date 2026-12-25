import { type AuditAction, isOrgRole, PAID_BY, type PaidBy, referenceOf } from '@kataar/shared';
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

const isPaidBy = (way: string): way is PaidBy => (PAID_BY as readonly string[]).includes(way);

/** What is gone, or never had a name, is told apart by the end of its id. */
const nameless = (kind: string, id: string): Named => ({
  name: `${kind.replaceAll('_', ' ')} ${referenceOf(id)}`,
});

export const whoDid = ({ actor }: Entry): string => {
  switch (actor.type) {
    case 'user':
      return actor.name ?? nameless('person', actor.id ?? '').name;
    case 'api_key':
      return actor.name ? `API key ${actor.name}` : nameless('API key', actor.id ?? '').name;
    case 'system':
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
    case 'event.created':
      return ['created ', target];
    case 'event.updated':
      return ['changed the draft of ', target];
    case 'event.deleted':
      return ['deleted the draft of ', word('name')];
    case 'event.published':
      return ['put ', target, ' on sale'];
    case 'event.sales_closed':
      return ['closed sales for ', target];
    case 'event.sales_reopened':
      return ['reopened sales for ', target];
    case 'event.opening_changed':
      return ['changed when sales open for ', target];
    case 'event.batches_changed':
      return ['changed the batches of ', target];
    case 'event.description_changed':
      return ['changed the description of ', target];
    case 'event.poster_changed':
      return [
        metadata.pictureId ? 'changed the poster of ' : 'took the picture off the poster of ',
        target,
      ];
    case 'event.people_changed':
      return metadata.pictureId === null
        ? ['took a picture next to a name off ', target]
        : ['changed who is on stage or supports ', target];
    case 'event.video_changed':
      return [metadata.videoId ? 'changed the video of ' : 'took the video away from ', target];
    case 'greeting.asked':
      return ['made a link for a greeting from ', word('performer')];
    case 'greeting.arrived':
      return ['received a greeting from ', word('performer')];
    case 'greeting.changed':
      return [
        metadata.shown ? 'showed buyers the greeting from ' : 'hid the greeting from ',
        word('performer'),
      ];
    case 'greeting.removed':
      return ['removed the greeting from ', word('performer'), ', or its link'];
    case 'event.type_changed':
      return ['changed what ', target, ' is'];
    case 'event.explore_changed':
      return metadata.onExplore ? ['let Explore show ', target] : ['took ', target, ' off Explore'];
    case 'event.taken_off_explore':
      return ['took ', target, ` off Explore. ${said('reason')}`];
    case 'event.back_on_explore':
      return ['put ', target, ' back on Explore'];
    case 'event.sales_stopped':
      return ['stopped the sales of ', target, `. ${said('reason')}`];
    case 'event.stop_lifted':
      return ['ended the stop of ', target];
    case 'event.cancelled':
      return ['cancelled ', target];
    case 'organization.checked':
      return ['checked the store. Explore shows its events'];
    case 'organization.check_open':
      return [`could not finish checking the store. ${said('reason')}`];
    case 'event.end_said':
      return metadata.endsAt === metadata.endsAtBefore
        ? ['said that ', target, ' ends when we guessed']
        : ['said when ', target, ' ends'];
    case 'event.date_changed':
      return [
        'moved ',
        target,
        ` from ${momentOf(said('startsAtBefore'))} to ${momentOf(said('startsAt'))}`,
      ];
    case 'event.pass_followed':
      return ['let ', target, ' reach one of its dates that was moved'];
    case 'event.rules_changed':
      return [
        'changed the age, the languages or the terms of ',
        target,
        metadata.minAgeBefore === metadata.minAge
          ? ''
          : `. Before: ${ageInWords(counted('minAgeBefore') || null)}`,
      ];
    case 'event.visit_changed':
      return ['changed what visitors of ', target, ' have to know'];
    case 'event.picked':
      return ['picked ', target, ' for a list on Explore'];
    case 'event.unpicked':
      return ['took ', target, ' off the list of picks on Explore'];
    case 'venue.created':
      return ['added the venue ', target, `, ${plural(counted('capacity'), 'place')}`];
    case 'venue.map_changed':
      return ['changed the map of ', target];
    case 'venue.place_changed':
      return ['changed the address or the gates of ', target];
    case 'booking.refunded':
      return [`refunded ${money()} on order `, target];
    case 'booking.cancelled':
      return counted('amountMinor') > 0
        ? [`gave ${money()} back for a cancelled event, order `, target]
        : ['took back the tickets of a cancelled event, order ', target];
    case 'booking.returned':
      return ['gave back order ', target, ', because the event was moved'];
    case 'refund.retried':
      return [`tried the refund of ${money()} on order `, target, ' again'];
    case 'invitation.created':
      return ['invited ', word('email'), ` as ${role('role')}`];
    case 'invitation.cancelled':
      return ['cancelled the invitation for ', word('email')];
    case 'member.added':
      return itself ? [`joined as ${role('role')}`] : ['added ', target, ` as ${role('role')}`];
    case 'member.role_updated':
      return ['changed ', target, ` from ${role('from')} to ${role('to')}`];
    case 'member.removed':
      return itself ? ['left the team'] : ['removed ', target];
    case 'organization.created':
      return ['opened the store'];
    case 'organization.updated':
      return ['renamed the organization to ', word('name')];
    case 'organization.profile_changed':
      return ['changed what buyers read about who sells'];
    case 'payout.created':
      return ['made a ', { name: `payout of ${money()}`, href: '/dashboard/money/payouts' }];
    case 'payout.failed':
      return [
        'could not send a ',
        { name: `payout of ${money()}`, href: '/dashboard/money/payouts' },
      ];
    case 'payout_account.created':
      return [`set up payouts to the account ending ${said('accountLast4')}`];
    case 'payout_account.change_requested':
      return [`asked to change the bank account to the one ending ${said('accountLast4')}`];
    case 'payout_account.changed':
      return [`changed the bank account to the one ending ${said('accountLast4')}`];
    case 'api_key.created':
      return ['made the API key ', target];
    case 'api_key.revoked':
      return ['revoked the API key ', target];
    case 'webhook.created':
      return ['added the webhook address ', word('host')];
    case 'webhook.updated':
      return ['changed the webhook address ', word('host')];
    case 'webhook.removed':
      return ['removed the webhook address ', word('host')];
    case 'webhook.turned_on':
      return ['turned the webhook address ', word('host'), ' on'];
    case 'webhook.turned_off':
      return ['turned the webhook address ', word('host'), ' off'];
    case 'orders.downloaded':
      return [`downloaded the orders from ${dayOf(said('from'))} to ${dayOf(said('to'))}`];
    case 'booking.created':
      return counted('totalMinor') > 0
        ? [`sold ${money('totalMinor')}, order `, target]
        : ['gave out free tickets, order ', target];
    case 'booking.taken_back':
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
    case 'event':
      return { name, href: `/dashboard/shows/${id}` };
    case 'member':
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
