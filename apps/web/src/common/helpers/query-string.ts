import type { QueryValues } from '@/common/types/helpers';

/** Leaves out what is empty. */
export const toQueryString = (values: QueryValues): string =>
  new URLSearchParams(
    Object.entries(values).flatMap(([key, value]) => (value ? [[key, String(value)]] : [])),
  ).toString();

export const pathWithQuery = (path: string, values: QueryValues): string => {
  const query = toQueryString(values);
  return query ? `${path}?${query}` : path;
};
