import { AUDIT_KINDS, type AuditFilter, NOT_SALES } from '@kataar/shared';

export const EVERYTHING = 'all';
export const ACTOR_SYSTEM = 'system';

export interface ActivityFilters {
  actor: string | null;
  kind: AuditFilter | typeof EVERYTHING;
}

const KIND_NAMES: Readonly<Record<ActivityFilters['kind'], string>> = {
  [NOT_SALES]: 'Everything except sales',
  [EVERYTHING]: 'Everything',
  events: 'Events',
  refunds: 'Refunds',
  team: 'Team',
  organization: 'Organization',
  payouts: 'Payouts',
  developers: 'Developers',
  downloads: 'Downloads',
  sales: 'Sales',
};
export const KIND_OPTIONS = ([NOT_SALES, EVERYTHING, ...AUDIT_KINDS] as const).map((value) => ({ value, label: KIND_NAMES[value] }));

/** What the address asks for. A kind it may not ask for is the usual one. */
export const readActivity = (address: URLSearchParams): ActivityFilters => ({
  actor: address.get('actor') || null,
  kind: KIND_OPTIONS.find(({ value }) => value === address.get('kind'))?.value ?? NOT_SALES,
});

export function activityPath({ actor, kind }: ActivityFilters): string {
  const address = new URLSearchParams();
  if (actor) address.set('actor', actor);
  if (kind !== NOT_SALES) address.set('kind', kind);
  return `/dashboard/settings/activity${address.size > 0 ? `?${address}` : ''}`;
}
