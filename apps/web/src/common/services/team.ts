import { HTTP_METHOD } from '@kataar/shared';
import { api } from '@/common/services/api';
import type { Team } from '@/common/types/services';

export const teamQuestion = { key: ['team'], ask: () => api<Team>(HTTP_METHOD.GET, '/v1/team') };
