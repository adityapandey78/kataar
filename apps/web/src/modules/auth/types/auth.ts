import type { SignInStep } from '@/modules/auth/constants/steps';

export interface SignInScreenProps {
  /** Null for the sign-in of no store in particular. */
  storeName: string | null;
  /** For someone who does not want to yet; null in a store. */
  lookAroundHref: string | null;
  /** `email`: ask for the address. `code`: an 8-digit code was sent to `email`. */
  step: SignInStep;
  email: string;
  busy: boolean;
  /** Which button that is about. Nothing for the main one. */
  pressed: string | undefined;
  error: string | null;
  passkeysSupported: boolean;
  /** Seconds until another code may be asked for; 0 when it may. */
  resendIn: number;
  onEmail(email: string): void;
  onCode(code: string): void;
  onResend(): void;
  onChangeEmail(): void;
  onPasskey(): void;
}

export type CodeStepProps = Pick<
  SignInScreenProps,
  'email' | 'busy' | 'pressed' | 'resendIn' | 'onCode' | 'onResend' | 'onChangeEmail'
>;
