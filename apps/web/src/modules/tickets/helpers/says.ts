import type { Says } from '@/common/helpers/operation';
import { ApiError, messageOf } from '@/common/services/api';

export const NO_MORE_MAILS: Says = {
  done: { words: 'No more mails about this event', mark: 'mail' },
  failed: 'Not stopped yet',
  unsure: { words: 'We could not tell if it was stopped', reason: 'No answer came. Check your connection, then press it again. That does no harm.' },
};

/** The code is the only thing that can be wrong, and nobody typed it. */
export const whyNotStopped = (error: unknown): string => (error instanceof ApiError && error.status === 400 ? 'This link is not whole. Open it from our mail again, or stop it in My tickets.' : messageOf(error));
