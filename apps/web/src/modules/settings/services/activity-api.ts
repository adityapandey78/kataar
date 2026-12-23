import type { AuditLog, Json } from '@kataar/shared';
import { api } from '@/common/services/api';
import { query } from '@/common/services/sales';
import { fetchTeam } from '@/common/services/team';
import { ACTOR_SYSTEM, type ActivityFilters, EVERYTHING } from '@/modules/settings/helpers/activity-filters';
import { fetchApiKeys } from '@/modules/settings/services/developers-api';

export type Activity = Json<AuditLog>;
export type Entry = Activity['data'][number];

export const fetchActivity = ({ actor, kind }: ActivityFilters, cursor: string | null) => api<Activity>('GET', `/v1/audit-events?${query({ actor, kind: kind === EVERYTHING ? null : kind, cursor })}`);

/** Everyone who can have done something, as choices. */
export async function fetchActors() {
  const [{ members }, keys] = await Promise.all([fetchTeam(), fetchApiKeys()]);
  return [
    ...members.map(({ userId, name, email }) => ({ value: userId, label: name || email })),
    ...keys.map(({ id, name }) => ({ value: id, label: `API key ${name}` })),
    { value: ACTOR_SYSTEM, label: 'Kataar' },
  ];
}
