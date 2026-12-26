import type { ValueOf } from '@kataar/shared';

export const ROLE_CONFLICT = {
  GONE: 'gone',
  ELSEWHERE: 'elsewhere',
} as const;
export type RoleConflict = ValueOf<typeof ROLE_CONFLICT>;
