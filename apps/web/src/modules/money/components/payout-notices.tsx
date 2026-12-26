'use client';
import { useSearchParams } from 'next/navigation';
import { PAYOUT_ACCOUNT_STATUS } from '@kataar/shared';
import { ButtonLink } from '@/common/components/button';
import { Notice } from '@/common/components/notice';
import { NOTICE_TONE } from '@/common/constants/looks';
import { SIGN } from '@/common/constants/moods';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';
import { ACCOUNT_SAVED } from '@/modules/money/constants/saved';
import {
  accountRefusedNotice,
  accountSavedNotice,
  noAccountNotice,
} from '@/modules/money/helpers/money-messages';
import { isCoolingDown, payoutSummary } from '@/modules/money/helpers/payout-summary';
import type { Payouts } from '@/modules/money/types/services';

export const AccountSavedNotice = ({ payouts: { account, now } }: { payouts: Payouts }) => {
  const saved = useSearchParams().get('saved');
  if (!account || !saved || !isCoolingDown(account, now)) {
    return null;
  }
  const { title, text } = accountSavedNotice(account, saved === ACCOUNT_SAVED.NEW);
  return (
    <Notice title={title} icon={SIGN.MONEY}>
      {text}
    </Notice>
  );
};

export const AccountProblemNotice = ({
  payouts,
  canManage,
}: {
  payouts: Payouts;
  canManage: boolean;
}) => {
  const { active } = useAccount();
  const { account } = payouts;
  const { amountMinor } = payoutSummary(payouts);
  if (!account) {
    return (
      <Notice
        tone={NOTICE_TONE.CAREFUL}
        {...noAccountNotice(amountMinor, active.name, canManage)}
        action={canManage && <ButtonLink href={ROUTE.PAYOUT_ACCOUNT}>Set up payouts</ButtonLink>}
      />
    );
  }
  if (account.status !== PAYOUT_ACCOUNT_STATUS.NEEDS_ATTENTION) {
    return null;
  }
  return (
    <Notice
      tone={NOTICE_TONE.FAILED}
      {...accountRefusedNotice(amountMinor, active.name, canManage)}
      action={canManage && <ButtonLink href={ROUTE.PAYOUT_ACCOUNT}>Check details</ButtonLink>}
    />
  );
};
