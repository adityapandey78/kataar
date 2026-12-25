import type { ValueOf } from '@kataar/shared';

export const SIGN_IN_STEP = {
  EMAIL: 'email',
  CODE: 'code',
} as const;
export type SignInStep = ValueOf<typeof SIGN_IN_STEP>;

export const LOGIN_STEP = {
  PASSWORD: 'password',
  CODE: 'code',
} as const;
export type LoginStep = ValueOf<typeof LOGIN_STEP>;

export const SIGNUP_STEP = {
  DETAILS: 'details',
  CODE: 'code',
} as const;
export type SignupStep = ValueOf<typeof SIGNUP_STEP>;
