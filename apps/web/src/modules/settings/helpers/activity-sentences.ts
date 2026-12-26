import { AUDIT_ACTION, type AuditAction, PAID_BY_OPTIONS, type PaidBy } from '@kataar/shared';
import { ROUTE } from '@/common/constants/routes';
import { INDIA_TIME_ZONE } from '@/common/constants/time';
import { ageInWords } from '@/common/helpers/age';
import { formatDayTime, plural, formatCalendarDay } from '@/common/helpers/format';
import { PAID_BY_NAMES } from '@/common/helpers/order-text';
import type { ActivityFacts, SentenceWriter } from '@/modules/settings/types/helpers';

// An old entry may lack a day or a moment. Whoever reads it is in the office, and so is nearly every venue
const dayText = (day: string) => (day ? formatCalendarDay(day) : '');

const formatMoment = (iso: string) => (iso ? formatDayTime(iso, INDIA_TIME_ZONE) : '');

const isPaidBy = (value: string): value is PaidBy =>
  (PAID_BY_OPTIONS as readonly string[]).includes(value);
const howItWasPaid = ({ text }: ActivityFacts) => {
  const paidBy = text('paidBy');
  return isPaidBy(paidBy) ? ` (${PAID_BY_NAMES[paidBy]})` : '';
};

const EVENT_SENTENCES = {
  [AUDIT_ACTION.EVENT_CREATED]: ({ target }) => ['created ', target],
  [AUDIT_ACTION.EVENT_UPDATED]: ({ target }) => ['changed the draft of ', target],
  [AUDIT_ACTION.EVENT_DELETED]: ({ named }) => ['deleted the draft of ', named('name')],
  [AUDIT_ACTION.EVENT_PUBLISHED]: ({ target }) => ['put ', target, ' on sale'],
  [AUDIT_ACTION.EVENT_SALES_CLOSED]: ({ target }) => ['closed sales for ', target],
  [AUDIT_ACTION.EVENT_SALES_REOPENED]: ({ target }) => ['reopened sales for ', target],
  [AUDIT_ACTION.EVENT_OPENING_CHANGED]: ({ target }) => ['changed when sales open for ', target],
  [AUDIT_ACTION.EVENT_BATCHES_CHANGED]: ({ target }) => ['changed the batches of ', target],
  [AUDIT_ACTION.EVENT_DESCRIPTION_CHANGED]: ({ target }) => ['changed the description of ', target],
  [AUDIT_ACTION.EVENT_POSTER_CHANGED]: ({ target, details }) => [
    details.pictureId ? 'changed the poster of ' : 'took the picture off the poster of ',
    target,
  ],
  [AUDIT_ACTION.EVENT_PEOPLE_CHANGED]: ({ target, details }) =>
    details.pictureId === null
      ? ['took a picture next to a name off ', target]
      : ['changed who is on stage or supports ', target],
  [AUDIT_ACTION.EVENT_VIDEO_CHANGED]: ({ target, details }) => [
    details.videoId ? 'changed the video of ' : 'took the video away from ',
    target,
  ],
  [AUDIT_ACTION.EVENT_TYPE_CHANGED]: ({ target }) => ['changed what ', target, ' is'],
  [AUDIT_ACTION.EVENT_SALES_STOPPED]: ({ target, text }) => [
    'stopped the sales of ',
    target,
    `. ${text('reason')}`,
  ],
  [AUDIT_ACTION.EVENT_STOP_LIFTED]: ({ target }) => ['ended the stop of ', target],
  [AUDIT_ACTION.EVENT_CANCELLED]: ({ target }) => ['cancelled ', target],
  [AUDIT_ACTION.EVENT_END_SAID]: ({ target, details }) =>
    details.endsAt === details.endsAtBefore
      ? ['said that ', target, ' ends when we guessed']
      : ['said when ', target, ' ends'],
  [AUDIT_ACTION.EVENT_DATE_CHANGED]: ({ target, text }) => [
    'moved ',
    target,
    ` from ${formatMoment(text('startsAtBefore'))} to ${formatMoment(text('startsAt'))}`,
  ],
  [AUDIT_ACTION.EVENT_PASS_FOLLOWED]: ({ target }) => [
    'let ',
    target,
    ' reach one of its dates that was moved',
  ],
  [AUDIT_ACTION.EVENT_RULES_CHANGED]: ({ target, details, count }) => [
    'changed the age, the languages or the terms of ',
    target,
    details.minAgeBefore === details.minAge
      ? ''
      : `. Before: ${ageInWords(count('minAgeBefore') || null)}`,
  ],
  [AUDIT_ACTION.EVENT_VISIT_CHANGED]: ({ target }) => [
    'changed what visitors of ',
    target,
    ' have to know',
  ],
} satisfies Partial<Record<AuditAction, SentenceWriter>>;

const GREETING_SENTENCES = {
  [AUDIT_ACTION.GREETING_ASKED]: ({ named }) => [
    'made a link for a greeting from ',
    named('performer'),
  ],
  [AUDIT_ACTION.GREETING_ARRIVED]: ({ named }) => ['received a greeting from ', named('performer')],
  [AUDIT_ACTION.GREETING_CHANGED]: ({ details, named }) => [
    details.shown ? 'showed buyers the greeting from ' : 'hid the greeting from ',
    named('performer'),
  ],
  [AUDIT_ACTION.GREETING_REMOVED]: ({ named }) => [
    'removed the greeting from ',
    named('performer'),
    ', or its link',
  ],
} satisfies Partial<Record<AuditAction, SentenceWriter>>;

const EXPLORE_SENTENCES = {
  [AUDIT_ACTION.EVENT_EXPLORE_CHANGED]: ({ target, details }) =>
    details.onExplore ? ['let Explore show ', target] : ['took ', target, ' off Explore'],
  [AUDIT_ACTION.EVENT_TAKEN_OFF_EXPLORE]: ({ target, text }) => [
    'took ',
    target,
    ` off Explore. ${text('reason')}`,
  ],
  [AUDIT_ACTION.EVENT_BACK_ON_EXPLORE]: ({ target }) => ['put ', target, ' back on Explore'],
  [AUDIT_ACTION.EVENT_PICKED]: ({ target }) => ['picked ', target, ' for a list on Explore'],
  [AUDIT_ACTION.EVENT_UNPICKED]: ({ target }) => [
    'took ',
    target,
    ' off the list of picks on Explore',
  ],
} satisfies Partial<Record<AuditAction, SentenceWriter>>;

const VENUE_SENTENCES = {
  [AUDIT_ACTION.VENUE_CREATED]: ({ target, count }) => [
    'added the venue ',
    target,
    `, ${plural(count('capacity'), 'place')}`,
  ],
  [AUDIT_ACTION.VENUE_MAP_CHANGED]: ({ target }) => ['changed the map of ', target],
  [AUDIT_ACTION.VENUE_PLACE_CHANGED]: ({ target }) => [
    'changed the address or the gates of ',
    target,
  ],
} satisfies Partial<Record<AuditAction, SentenceWriter>>;

const ORDER_SENTENCES = {
  [AUDIT_ACTION.BOOKING_REFUNDED]: ({ target, money }) => [`refunded ${money()} on order `, target],
  [AUDIT_ACTION.BOOKING_CANCELLED]: ({ target, count, money }) =>
    count('amountMinor') > 0
      ? [`gave ${money()} back for a cancelled event, order `, target]
      : ['took back the tickets of a cancelled event, order ', target],
  [AUDIT_ACTION.BOOKING_RETURNED]: ({ target }) => [
    'gave back order ',
    target,
    ', because the event was moved',
  ],
  [AUDIT_ACTION.REFUND_RETRIED]: ({ target, money }) => [
    `tried the refund of ${money()} on order `,
    target,
    ' again',
  ],
  [AUDIT_ACTION.ORDERS_DOWNLOADED]: ({ text }) => [
    `downloaded the orders from ${dayText(text('from'))} to ${dayText(text('to'))}`,
  ],
  [AUDIT_ACTION.BOOKING_CREATED]: ({ target, count, money }) =>
    count('totalMinor') > 0
      ? [`sold ${money('totalMinor')}, order `, target]
      : ['gave out free tickets, order ', target],
  [AUDIT_ACTION.BOOKING_TAKEN_BACK]: (facts) => [
    'cancelled order ',
    facts.target,
    facts.count('amountMinor') > 0
      ? `. To give back by hand: ${facts.money()}${howItWasPaid(facts)}`
      : '',
  ],
} satisfies Partial<Record<AuditAction, SentenceWriter>>;

const TEAM_SENTENCES = {
  [AUDIT_ACTION.INVITATION_CREATED]: ({ named, role }) => [
    'invited ',
    named('email'),
    ` as ${role('role')}`,
  ],
  [AUDIT_ACTION.INVITATION_CANCELLED]: ({ named }) => [
    'cancelled the invitation for ',
    named('email'),
  ],
  [AUDIT_ACTION.MEMBER_ADDED]: ({ target, role, isAboutSelf }) =>
    isAboutSelf ? [`joined as ${role('role')}`] : ['added ', target, ` as ${role('role')}`],
  [AUDIT_ACTION.MEMBER_ROLE_UPDATED]: ({ target, role }) => [
    'changed ',
    target,
    ` from ${role('from')} to ${role('to')}`,
  ],
  [AUDIT_ACTION.MEMBER_REMOVED]: ({ target, isAboutSelf }) =>
    isAboutSelf ? ['left the team'] : ['removed ', target],
} satisfies Partial<Record<AuditAction, SentenceWriter>>;

const ORGANIZATION_SENTENCES = {
  [AUDIT_ACTION.ORGANIZATION_CHECKED]: () => ['checked the store. Explore shows its events'],
  [AUDIT_ACTION.ORGANIZATION_CHECK_OPEN]: ({ text }) => [
    `could not finish checking the store. ${text('reason')}`,
  ],
  [AUDIT_ACTION.ORGANIZATION_CREATED]: () => ['opened the store'],
  [AUDIT_ACTION.ORGANIZATION_UPDATED]: ({ named }) => [
    'renamed the organization to ',
    named('name'),
  ],
  [AUDIT_ACTION.ORGANIZATION_PROFILE_CHANGED]: () => ['changed what buyers read about who sells'],
} satisfies Partial<Record<AuditAction, SentenceWriter>>;

const PAYOUT_SENTENCES = {
  [AUDIT_ACTION.PAYOUT_CREATED]: ({ money }) => [
    'made a ',
    { name: `payout of ${money()}`, href: ROUTE.PAYOUTS },
  ],
  [AUDIT_ACTION.PAYOUT_FAILED]: ({ money }) => [
    'could not send a ',
    { name: `payout of ${money()}`, href: ROUTE.PAYOUTS },
  ],
  [AUDIT_ACTION.PAYOUT_ACCOUNT_CREATED]: ({ text }) => [
    `set up payouts to the account ending ${text('accountLast4')}`,
  ],
  [AUDIT_ACTION.PAYOUT_ACCOUNT_CHANGE_REQUESTED]: ({ text }) => [
    `asked to change the bank account to the one ending ${text('accountLast4')}`,
  ],
  [AUDIT_ACTION.PAYOUT_ACCOUNT_CHANGED]: ({ text }) => [
    `changed the bank account to the one ending ${text('accountLast4')}`,
  ],
} satisfies Partial<Record<AuditAction, SentenceWriter>>;

const DEVELOPER_SENTENCES = {
  [AUDIT_ACTION.API_KEY_CREATED]: ({ target }) => ['made the API key ', target],
  [AUDIT_ACTION.API_KEY_REVOKED]: ({ target }) => ['revoked the API key ', target],
  [AUDIT_ACTION.WEBHOOK_CREATED]: ({ named }) => ['added the webhook address ', named('host')],
  [AUDIT_ACTION.WEBHOOK_UPDATED]: ({ named }) => ['changed the webhook address ', named('host')],
  [AUDIT_ACTION.WEBHOOK_REMOVED]: ({ named }) => ['removed the webhook address ', named('host')],
  [AUDIT_ACTION.WEBHOOK_TURNED_ON]: ({ named }) => [
    'turned the webhook address ',
    named('host'),
    ' on',
  ],
  [AUDIT_ACTION.WEBHOOK_TURNED_OFF]: ({ named }) => [
    'turned the webhook address ',
    named('host'),
    ' off',
  ],
} satisfies Partial<Record<AuditAction, SentenceWriter>>;

/** A new action without a sentence fails the typecheck. */
export const ACTIVITY_SENTENCES: Readonly<Record<AuditAction, SentenceWriter>> = {
  ...EVENT_SENTENCES,
  ...GREETING_SENTENCES,
  ...EXPLORE_SENTENCES,
  ...VENUE_SENTENCES,
  ...ORDER_SENTENCES,
  ...TEAM_SENTENCES,
  ...ORGANIZATION_SENTENCES,
  ...PAYOUT_SENTENCES,
  ...DEVELOPER_SENTENCES,
};
