import { type ApiKeyList, type Json, type NewApiKey } from '@kataar/shared';
import { api, nullIfNotFound } from '@/common/services/api';

export const apiKeysQuery = {
  key: ['api-keys'],
  fetch: () => api.get<Json<ApiKeyList>>('/v1/api-keys').then(({ data }) => data),
};
export const createApiKey = (name: string) => api.post<Json<NewApiKey>>('/v1/api-keys', { name });
/** Gone already, after an answer that was lost or by somebody else, is what they wanted. */
export const revokeApiKey = (id: string) =>
  nullIfNotFound(api.delete(`/v1/api-keys/${encodeURIComponent(id)}`));
