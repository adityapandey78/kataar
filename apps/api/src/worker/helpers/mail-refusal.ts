/**
 * Whether the mail server turned away this one message: its recipient or its content. Null for everything else, a
 * refused login or sender included, since that would fail every other email too.
 */
export const refusalOf = (error: unknown): 'for_good' | 'for_now' | null => {
  const { command, responseCode } = error as { command?: string; responseCode?: number };
  if (responseCode === undefined || (command !== 'RCPT TO' && command !== 'DATA')) {
    return null;
  }
  if (responseCode >= 500) {
    return 'for_good';
  }
  return command === 'RCPT TO' ? 'for_now' : null;
};
