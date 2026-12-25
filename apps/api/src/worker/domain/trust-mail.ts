import { MAIL_KIND, type MailKind } from '@/common/constants/mails.js';
import {
  holderCanGo,
  holderShouldWait,
  placesAreBack,
  reportIsAnswered,
} from '@/worker/domain/mails/buyer-mails.js';
import { holderHasNewDate, passLosesOneDate } from '@/worker/domain/mails/date-mails.js';
import {
  reportCameIn,
  storeHasChanged,
  storeWaitsForCheck,
} from '@/worker/domain/mails/operator-mails.js';
import {
  eventHasNewCategory,
  eventIsBackOnExplore,
  eventIsOffExplore,
  salesAreOpenAgain,
  salesAreStopped,
  storeIsApproved,
  storeIsBeingChecked,
  storeNeedsMore,
} from '@/worker/domain/mails/organizer-mails.js';
import type { Letter, MailContext } from '@/worker/types/domain.js';

/** Null when it does not hold any more: whoever decided has decided again since. */
export const trustMail = (kind: MailKind, context: MailContext): Letter | null => {
  if (context.event?.cancelled && isAboutOneEvent(kind)) {
    return null;
  }
  switch (kind) {
    case MAIL_KIND.STORE_CHECKING:
      return storeIsBeingChecked(context);
    case MAIL_KIND.STORE_APPROVED:
      return storeIsApproved(context);
    case MAIL_KIND.STORE_NOT_YET:
      return storeNeedsMore(context);
    case MAIL_KIND.EVENT_TAKEN_OFF:
      return eventIsOffExplore(context);
    case MAIL_KIND.EVENT_BACK_ON:
      return eventIsBackOnExplore(context);
    case MAIL_KIND.EVENT_STOPPED:
      return salesAreStopped(context);
    case MAIL_KIND.EVENT_OPEN_AGAIN:
      return salesAreOpenAgain(context);
    case MAIL_KIND.EVENT_MOVED:
      return eventHasNewCategory(context);
    case MAIL_KIND.HOLDER_STOPPED:
      return holderShouldWait(context);
    case MAIL_KIND.HOLDER_GOES_AHEAD:
      return holderCanGo(context);
    case MAIL_KIND.HOLDER_MOVED:
      return holderHasNewDate(context);
    case MAIL_KIND.HOLDER_DATE_CANCELLED:
      return passLosesOneDate(context);
    case MAIL_KIND.WAITER_PLACES_BACK:
      return placesAreBack(context);
    case MAIL_KIND.REPORT_ANSWERED:
      return reportIsAnswered(context);
    case MAIL_KIND.KATAAR_STORE_WAITING:
      return storeWaitsForCheck(context);
    case MAIL_KIND.KATAAR_STORE_CHANGED:
      return storeHasChanged(context);
    case MAIL_KIND.KATAAR_REPORT:
      return reportCameIn(context);
  }
};

/** Sales and tickets of a cancelled event have ended, and its buyers know that from another mail. */
const isAboutOneEvent = (kind: MailKind): boolean =>
  kind !== MAIL_KIND.HOLDER_DATE_CANCELLED && /^(event|holder)\./.test(kind);
