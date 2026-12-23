export interface SignInScreenProps {
  /** Null for the sign-in of no store in particular. */
  storeName: string | null;
  /** For someone who does not want to yet; null in a store. */
  lookAroundHref: string | null;
  /** `email`: ask for the address. `code`: an 8-digit code was sent to `email`. */
  step: 'email' | 'code';
  email: string;
  busy: boolean;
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

export type CodeStepProps = Pick<SignInScreenProps, 'email' | 'busy' | 'resendIn' | 'onCode' | 'onResend' | 'onChangeEmail'>;
