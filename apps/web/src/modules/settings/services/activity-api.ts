import { type AuditLog, HTTP_METHOD, type Json } from '@kataar/shared';
import { momentsOf } from '@/common/helpers/wall-clock';
import { api } from '@/common/services/api';
import { query } from '@/common/services/sales';
import { teamQuestion } from '@/common/services/team';
import {
  ACTOR_SYSTEM,
  type ActivityFilters,
  EVERYTHING,
} from '@/modules/settings/helpers/activity-filters';
import { apiKeysQuestion } from '@/modules/settings/services/developers-api';

export type Activity = Json<AuditLog>;
export type Entry = Activity['data'][number];

export const activityQuestion = ({ actor, kind, days }: ActivityFilters, timeZone: string) => ({
  key: ['activity', actor, kind, days, timeZone],
  ask: (cursor: string | null) =>
    api<Activity>(
      HTTP_METHOD.GET,
      `/v1/audit-events?${query({ actor, kind: kind === EVERYTHING ? null : kind, ...(days && momentsOf(days, timeZone)), cursor })}`,
    ),
});

/** Everyone who can have done something, as choices. */
export const actorsQuestion = {
  key: ['activity', 'actors'],
  ask: async () => {
    const [{ members }, keys] = await Promise.all([teamQuestion.ask(), apiKeysQuestion.ask()]);
    return [
      ...members.map(({ userId, name, email }) => ({ value: userId, label: name || email })),
      ...keys.map(({ id, name }) => ({ value: id, label: `API key ${name}` })),
      { value: ACTOR_SYSTEM, label: 'Kataar' },
    ];
  },
};
