import { HTTP_METHOD, type Json, type TeamView } from '@kataar/shared';
import { api } from '@/common/services/api';

export type Team = Json<TeamView>;

export const teamQuestion = { key: ['team'], ask: () => api<Team>(HTTP_METHOD.GET, '/v1/team') };
