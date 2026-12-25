/** Everything that is written down about an organization, by the kind of thing it is. */
export const AUDIT_ACTIONS = {
  events: [
    'event.created',
    'event.updated',
    'event.deleted',
    'event.published',
    'event.sales_closed',
    'event.sales_reopened',
    'event.description_changed',
    'event.type_changed',
    'event.rules_changed',
    'event.visit_changed',
    'event.poster_changed',
    'event.video_changed',
    'event.people_changed',
    'event.opening_changed',
    'event.batches_changed',
    'event.end_said',
    'event.date_changed',
    'event.pass_followed',
    'event.explore_changed',
    'event.taken_off_explore',
    'event.back_on_explore',
    'event.sales_stopped',
    'event.stop_lifted',
    'event.picked',
    'event.unpicked',
    'event.cancelled',
    'greeting.asked',
    'greeting.arrived',
    'greeting.changed',
    'greeting.removed',
    'venue.created',
    'venue.map_changed',
    'venue.place_changed',
  ],
  refunds: ['booking.refunded', 'booking.returned', 'booking.taken_back', 'refund.retried'],
  team: [
    'invitation.created',
    'invitation.cancelled',
    'member.added',
    'member.role_updated',
    'member.removed',
  ],
  organization: [
    'organization.created',
    'organization.updated',
    'organization.profile_changed',
    'organization.checked',
    'organization.check_open',
  ],
  payouts: [
    'payout.created',
    'payout.failed',
    'payout_account.created',
    'payout_account.change_requested',
    'payout_account.changed',
  ],
  developers: [
    'api_key.created',
    'api_key.revoked',
    'webhook.created',
    'webhook.updated',
    'webhook.removed',
    'webhook.turned_on',
    'webhook.turned_off',
  ],
  downloads: ['orders.downloaded'],
  sales: ['booking.created', 'booking.cancelled'],
} as const;
export type AuditKind = keyof typeof AUDIT_ACTIONS;
export type AuditAction = (typeof AUDIT_ACTIONS)[AuditKind][number];
export const AUDIT_KINDS = Object.keys(AUDIT_ACTIONS) as AuditKind[];

/** One flash sale writes ten thousand sales, and a cancelled event takes as many back. A changed role should not drown in them. */
export const NOT_SALES = 'not_sales';
export type AuditFilter = AuditKind | typeof NOT_SALES;

export const AUDIT_ACTOR_TYPES = ['user', 'api_key', 'system'] as const;
export type AuditActorType = (typeof AUDIT_ACTOR_TYPES)[number];

export const AUDIT_TARGET_TYPES = [
  'event',
  'greeting',
  'venue',
  'booking',
  'refund',
  'invitation',
  'member',
  'organization',
  'payout',
  'payout_account',
  'api_key',
  'webhook',
] as const;
export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number];
