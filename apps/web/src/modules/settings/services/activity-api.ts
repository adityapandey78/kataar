import { HTTP_METHOD } from '@kataar/shared';
import { toQueryString } from '@/common/helpers/query-string';
import { dayRangeToIsoPeriod } from '@/common/helpers/wall-clock';
import { api } from '@/common/services/api';
import { teamQuery } from '@/common/services/team';
import {
  ACTOR_SYSTEM,
  type ActivityFilters,
  EVERYTHING,
} from '@/modules/settings/helpers/activity-filters';
import { apiKeysQuery } from '@/modules/settings/services/developers-api';
import type { Activity } from '@/modules/settings/types/services';

export const activityQuery = ({ actor, kind, days }: ActivityFilters, timeZone: string) => ({
  key: ['activity', actor, kind, days, timeZone],
  fetch: (cursor: string | null) =>
    api<Activity>(
      HTTP_METHOD.GET,
      `/v1/audit-events?${toQueryString({ actor, kind: kind === EVERYTHING ? null : kind, ...(days && dayRangeToIsoPeriod(days, timeZone)), cursor })}`,
    ),
});

export const actorOptionsQuery = {
  key: ['activity', 'actors'],
  fetch: async () => {
    const [{ members }, keys] = await Promise.all([teamQuery.fetch(), apiKeysQuery.fetch()]);
    return [
      ...members.map(({ userId, name, email }) => ({ value: userId, label: name || email })),
      ...keys.map(({ id, name }) => ({ value: id, label: `API key ${name}` })),
      { value: ACTOR_SYSTEM, label: 'Kataar' },
    ];
  },
};
