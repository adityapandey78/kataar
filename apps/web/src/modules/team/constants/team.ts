import type { ValueOf } from '@kataar/shared';

/** Why somebody's role is not what the page said. */
export const ROLE_OVERTAKEN = {
  GONE: 'gone',
  ELSEWHERE: 'elsewhere',
} as const;
export type RoleOvertaken = ValueOf<typeof ROLE_OVERTAKEN>;
