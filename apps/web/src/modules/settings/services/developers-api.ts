import type { ApiKeyList, Json, NewApiKey } from '@kataar/shared';
import { api } from '@/common/services/api';

export type ApiKey = Json<ApiKeyList>['data'][number];

export const fetchApiKeys = () => api<Json<ApiKeyList>>('GET', '/v1/api-keys').then(({ data }) => data);
export const createApiKey = (name: string) => api<Json<NewApiKey>>('POST', '/v1/api-keys', { name });
export const revokeApiKey = (id: string) => api('DELETE', `/v1/api-keys/${encodeURIComponent(id)}`);
