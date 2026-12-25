import type { ReactNode } from 'react';
import type { VisitorSide } from '@/modules/landing/constants/sale';

export interface Way {
  href: string;
  label: string;
}

export interface DemoEntry {
  label: string;
  note: string;
  href: string;
  /** Already signed in as this person, so there is only a page to open. */
  isMe: boolean;
  busy: boolean;
  disabled: boolean;
  error: string | null;
  onEnter(): void;
}

export interface ChoiceProps {
  side: VisitorSide;
  title: string;
  text: string;
  art: ReactNode;
  way: Way;
  signedIn: boolean;
  demo: DemoEntry | null;
}
