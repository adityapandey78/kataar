import { MAIL_REFUSAL, type MailRefusal } from '@/worker/constants/worker.js';

const SMTP_COMMAND = { RECIPIENT: 'RCPT TO', CONTENT: 'DATA' } as const;

/**
 * Whether the mail server turned away this one message: its recipient or its content. Null for everything else, a
 * refused login or sender included, since that would fail every other email too.
 */
export const refusalOf = (error: unknown): MailRefusal | null => {
  const { command, responseCode } = error as { command?: string; responseCode?: number };
  if (
    responseCode === undefined ||
    (command !== SMTP_COMMAND.RECIPIENT && command !== SMTP_COMMAND.CONTENT)
  ) {
    return null;
  }
  if (responseCode >= 500) {
    return MAIL_REFUSAL.FOR_GOOD;
  }
  return command === SMTP_COMMAND.RECIPIENT ? MAIL_REFUSAL.FOR_NOW : null;
};
