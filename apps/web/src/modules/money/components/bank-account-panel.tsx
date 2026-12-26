import { PAYOUT_ACCOUNT_STATUS } from '@kataar/shared';
import { Edit } from '@/common/components/icons';
import { Panel, Row, Rows } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { ROUTE } from '@/common/constants/routes';
import type { PayoutAccount } from '@/modules/money/types/services';

const STATUS_TEXT: Readonly<Record<PayoutAccount['status'], string>> = {
  [PAYOUT_ACCOUNT_STATUS.CHECKING]:
    'Razorpay is checking these details. We ask once a day, and cannot say how long it takes.',
  [PAYOUT_ACCOUNT_STATUS.ACTIVE]: 'Ready for payouts',
  [PAYOUT_ACCOUNT_STATUS.NEEDS_ATTENTION]: 'Needs correct details',
};

export const BankAccountPanel = ({
  account: { holderName, accountLast4, status },
  canManage,
}: {
  account: PayoutAccount;
  canManage: boolean;
}) => (
  <Panel title="Bank account">
    <Rows>
      <Row
        title={`${holderName}, account ending ${accountLast4}`}
        detail={STATUS_TEXT[status]}
        action={
          canManage && (
            <ActionLink href={ROUTE.PAYOUT_ACCOUNT}>
              <Edit />
              Change bank account
            </ActionLink>
          )
        }
      />
    </Rows>
  </Panel>
);
