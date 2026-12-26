import { PAYOUT_CURRENCY, PERMISSION, type Preferences } from '@kataar/shared';
import { SHOW_STATE } from '@/common/constants/show-state';
import { formatCount } from '@/common/helpers/format';
import { formatPayoutDay, payoutAvailableFrom } from '@/common/helpers/payout-day';
import { showState } from '@/common/helpers/show-state';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import type { Sales } from '@/common/types/services';

export const StatusSentence = ({ sales }: { sales: Sales }) => {
  const { account, can } = useAccount();
  const sentence = statusText(sales, account.preferences, can(PERMISSION.PAYOUT_READ));
  return sentence && <p className="mt-5 text-lg">{sentence}</p>;
};

const statusText = (
  { show, now, money }: Sales,
  preferences: Preferences,
  maySeePayouts: boolean,
): string | null => {
  switch (showState(show, now)) {
    case SHOW_STATE.SOLD_OUT:
      return `All ${formatCount(show.capacity)} places have an owner.`;
    case SHOW_STATE.ON_SALE:
    case SHOW_STATE.NEARLY_GONE:
    case SHOW_STATE.ALL_TAKEN:
      if (show.sold > 0 || !show.publishedAt) {
        return null;
      }
      return `On sale since ${formatWhen(onSaleSince(show.publishedAt, show.salesOpenAt), preferences)}, and no tickets sold yet. Share the link so people can find it.`;
    case SHOW_STATE.OVER: {
      const availableFrom = payoutAvailableFrom(show);
      const hasPayout = money?.currency === PAYOUT_CURRENCY && money.yoursMinor > 0;
      return hasPayout && maySeePayouts && availableFrom > now
        ? `The money can leave from ${formatPayoutDay(availableFrom)}.`
        : null;
    }
    case SHOW_STATE.DRAFT:
    case SHOW_STATE.CANCELLED:
    case SHOW_STATE.STARTED:
    case SHOW_STATE.CLOSED:
    case SHOW_STATE.OPENS_LATER:
      return null;
  }
};

/** Sales open with the event, or later. Both are written the same way, so they compare as they are. */
const onSaleSince = (publishedAt: string, salesOpenAt: string | null) =>
  salesOpenAt && salesOpenAt > publishedAt ? salesOpenAt : publishedAt;
