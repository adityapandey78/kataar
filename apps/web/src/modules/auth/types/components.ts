import type { ReactNode } from 'react';
import type { Invitation } from '@/modules/auth/types/services';

export interface EntranceProps {
  /** Null while it is not known who came: then the loader stands alone. */
  title: string | null;
  /** From 0 to 1. */
  progress?: number;
  error?: string | null;
  children: ReactNode;
  footer?: ReactNode;
}

export interface SignInScreenProps {
  storeName: string | null;
  /** Null in a store. */
  lookAroundHref: string | null;
  isCodeSent: boolean;
  email: string;
  busy: boolean;
  /** Undefined for the main one. */
  pressed: string | undefined;
  error: string | null;
  hasPasskeySupport: boolean;
  /** In seconds. */
  resendIn: number;
  onSubmitEmail(email: string): void;
  onSubmitCode(code: string): void;
  onResendCode(): void;
  onChangeEmail(): void;
  onUsePasskey(): void;
}

export type CodeStepProps = Pick<
  SignInScreenProps,
  'email' | 'busy' | 'pressed' | 'resendIn' | 'onSubmitCode' | 'onResendCode' | 'onChangeEmail'
>;

/** Undefined for the main one. */
export type LoginButtonState = Pick<SignInScreenProps, 'busy' | 'pressed'>;

export interface NewOrganizer {
  name: string;
  email: string;
}

export interface NewStore {
  name: string;
  slug: string;
  /** Null when we know their name already. */
  ownerName: string | null;
}

export interface OpenInvitationProps {
  invitation: Invitation;
  busy: boolean;
  onJoin(): void;
  onDecline(): Promise<unknown>;
}
