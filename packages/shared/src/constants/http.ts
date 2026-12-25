import type { ValueOf } from '../helpers/values-of.ts';

export const HTTP_METHOD = {
  GET: 'GET',
  POST: 'POST',
  PUT: 'PUT',
  PATCH: 'PATCH',
  DELETE: 'DELETE',
} as const;
export type HttpMethod = ValueOf<typeof HTTP_METHOD>;
