import type { Says } from '@/common/helpers/operation';

/** `from`: the one that is open. After being removed from a team there is none. */
export const switched = (to: string, from?: string): Says => ({
  done: `You are now in ${to}`,
  failed: from ? `You are still in ${from}` : `Not opened: ${to}`,
});
