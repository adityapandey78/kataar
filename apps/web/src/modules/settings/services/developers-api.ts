import type { ApiKeyList, Json, NewApiKey } from '@kataar/shared';
import { api, orNull } from '@/common/services/api';

export type ApiKey = Json<ApiKeyList>['data'][number];

export const apiKeysQuestion = {
  key: ['api-keys'],
  ask: () => api<Json<ApiKeyList>>('GET', '/v1/api-keys').then(({ data }) => data),
};
export const createApiKey = (name: string) =>
  api<Json<NewApiKey>>('POST', '/v1/api-keys', { name });
/** Gone already, after an answer that was lost or by somebody else, is what they wanted. */
export const revokeApiKey = (id: string) =>
  orNull(api('DELETE', `/v1/api-keys/${encodeURIComponent(id)}`));
