import { type ApiKeyList, HTTP_METHOD, type Json, type NewApiKey } from '@kataar/shared';
import { api, nullIfNotFound } from '@/common/services/api';

export const apiKeysQuery = {
  key: ['api-keys'],
  fetch: () => api<Json<ApiKeyList>>(HTTP_METHOD.GET, '/v1/api-keys').then(({ data }) => data),
};
export const createApiKey = (name: string) =>
  api<Json<NewApiKey>>(HTTP_METHOD.POST, '/v1/api-keys', { name });
/** Gone already, after an answer that was lost or by somebody else, is what they wanted. */
export const revokeApiKey = (id: string) =>
  nullIfNotFound(api(HTTP_METHOD.DELETE, `/v1/api-keys/${encodeURIComponent(id)}`));
