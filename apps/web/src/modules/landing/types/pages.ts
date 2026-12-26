import type { ReactNode } from 'react';
import type { VisitorSide } from '@/modules/landing/constants/sale';

export interface ContinueLink {
  href: string;
  label: string;
}

export interface DemoEntry extends ContinueLink {
  note: string;
  isMe: boolean;
  isBusy: boolean;
  isDisabled: boolean;
  error: string | null;
  onEnter(): void;
}

export interface SideChoiceProps {
  side: VisitorSide;
  title: string;
  text: string;
  art: ReactNode;
  ownLink: ContinueLink;
  isSignedIn: boolean;
  demo: DemoEntry | null;
}
