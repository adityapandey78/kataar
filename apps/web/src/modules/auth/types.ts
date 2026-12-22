export interface SignInScreenProps {
  storeName: string;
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
