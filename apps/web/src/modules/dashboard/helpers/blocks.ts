import type { Block } from '@/modules/dashboard/types/hooks';

export const isAnswered = ({ data, error }: Block<unknown>): boolean =>
  data !== undefined || error !== null;

/** It did not come, and says so at the top. Its panel would only say it again. */
export const isMissing = ({ data, error }: Block<unknown>): boolean => !data && error !== null;
