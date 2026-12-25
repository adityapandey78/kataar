import { type ApiKeyList, HTTP_METHOD, type Json, type NewApiKey } from '@kataar/shared';
import { api, orNull } from '@/common/services/api';

export type ApiKey = Json<ApiKeyList>['data'][number];

export const apiKeysQuestion = {
  key: ['api-keys'],
  ask: () => api<Json<ApiKeyList>>(HTTP_METHOD.GET, '/v1/api-keys').then(({ data }) => data),
};
export const createApiKey = (name: string) =>
  api<Json<NewApiKey>>(HTTP_METHOD.POST, '/v1/api-keys', { name });
/** Gone already, after an answer that was lost or by somebody else, is what they wanted. */
export const revokeApiKey = (id: string) =>
  orNull(api(HTTP_METHOD.DELETE, `/v1/api-keys/${encodeURIComponent(id)}`));
