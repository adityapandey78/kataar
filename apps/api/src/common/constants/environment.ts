import { type ValueOf, valuesOf } from '@kataar/shared';

export const ENVIRONMENT = {
  DEVELOPMENT: 'development',
  TEST: 'test',
  PRODUCTION: 'production',
} as const;
export type Environment = ValueOf<typeof ENVIRONMENT>;
export const ENVIRONMENTS = valuesOf(ENVIRONMENT);
