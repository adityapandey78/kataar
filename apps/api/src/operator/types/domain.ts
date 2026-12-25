import type { EventType } from '@kataar/shared';
import type { ReportAnswer } from '@/common/constants/trust.js';
import type { OPERATOR_COMMAND } from '@/operator/constants/commands.js';

/** What somebody at Kataar can have done, by command line. */
export type Command =
  | { name: typeof OPERATOR_COMMAND.LIST }
  | { name: typeof OPERATOR_COMMAND.NUMBERS }
  | { name: typeof OPERATOR_COMMAND.APPROVE; store: string }
  | { name: typeof OPERATOR_COMMAND.NOT_YET; store: string; reason: string }
  | {
      name: typeof OPERATOR_COMMAND.OFF_EXPLORE | typeof OPERATOR_COMMAND.STOP;
      eventId: string;
      reason: string;
    }
  | { name: typeof OPERATOR_COMMAND.TAKE_PICTURE; eventId: string; of: string }
  | { name: typeof OPERATOR_COMMAND.TAKE_GREETING; eventId: string; greetingId: string }
  | {
      name:
        | typeof OPERATOR_COMMAND.ON_EXPLORE
        | typeof OPERATOR_COMMAND.OPEN
        | typeof OPERATOR_COMMAND.TAKE_POSTER
        | typeof OPERATOR_COMMAND.TAKE_VIDEO
        | typeof OPERATOR_COMMAND.PICK
        | typeof OPERATOR_COMMAND.UNPICK;
      eventId: string;
    }
  | { name: typeof OPERATOR_COMMAND.MOVE; eventId: string; type: EventType }
  | {
      name: typeof OPERATOR_COMMAND.ANSWER;
      reportId: string;
      answer: ReportAnswer;
      text: string | null;
    };
