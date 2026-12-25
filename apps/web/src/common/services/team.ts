import type { Json, TeamView } from '@kataar/shared';
import { api } from '@/common/services/api';

export type Team = Json<TeamView>;

export const teamQuestion = { key: ['team'], ask: () => api<Team>('GET', '/v1/team') };
