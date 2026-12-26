import type { Side } from '@kataar/demo';
import type { ButtonTone } from '@/common/constants/looks';

export interface WelcomeWords {
  title: string;
  text: string;
  button: string;
  tone: ButtonTone;
}

export interface WelcomeProps {
  side: Side;
  open: boolean;
  onClose(): void;
}

export interface NoticeProps {
  side: Side;
  /** Whose popup was closed before. */
  seen: Side[];
  isStripClosed: boolean;
}
