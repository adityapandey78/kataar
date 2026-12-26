import { api } from '@/common/services/api';
import type { Team } from '@/common/types/services';

export const teamQuery = { key: ['team'], fetch: () => api.get<Team>('/v1/team') };
