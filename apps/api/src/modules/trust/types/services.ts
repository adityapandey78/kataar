import type { ORGANIZER_CHECK_STATE } from '@/common/constants/trust.js';

export type Decision =
  | { state: typeof ORGANIZER_CHECK_STATE.APPROVED }
  | { state: typeof ORGANIZER_CHECK_STATE.NOT_YET; reason: string };
