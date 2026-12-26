import type { ActionMessages } from '@/common/types/helpers';

/** After being removed from a team there is none. */
export const switchMessages = (to: string, from?: string): ActionMessages => ({
  success: `You are now in ${to}`,
  failure: from ? `You are still in ${from}` : `Not opened: ${to}`,
});
