import type { HolderMailKind, MailKind, PersonMailKind } from '@/common/constants/mails.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  /** Who gets an answer to it. Left out: nobody reads one. */
  replyTo?: string;
}

export type NewMail = { orgId: string; eventId?: string; reportId?: string } & (
  | { kind: Exclude<MailKind, PersonMailKind> }
  | { kind: PersonMailKind; eventId: string; userId: string; moveId?: string }
);

export interface ToHolders {
  kind: HolderMailKind;
  orgId: string;
  eventId: string;
  moveId?: string;
  /** Whose buyers hear of it: also those of a pass for its whole series, or those alone. Left out: its own. */
  buyersOf?: string[];
}
