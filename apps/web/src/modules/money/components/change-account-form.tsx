'use client';
import { useRouter } from 'next/navigation';
import { type SubmitEvent, useState } from 'react';
import { PAYOUT_ACCOUNT_STATUS, PAYOUT_COOLING_HOURS } from '@kataar/shared';
import { ConfirmDialog } from '@/common/components/dialog';
import { Notice } from '@/common/components/notice';
import { NOTICE_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { useAction } from '@/common/hooks/use-action';
import { AccountForm } from '@/modules/money/components/account-form';
import { BankFields } from '@/modules/money/components/payee-fields';
import { ACCOUNT_SAVED } from '@/modules/money/constants/saved';
import {
  changeAccountMessages,
  changeAccountProblem,
} from '@/modules/money/helpers/money-messages';
import { EMPTY_BANK, toBankDetails, validateBank } from '@/modules/money/helpers/payee-form';
import { useValidatedForm } from '@/modules/money/hooks/use-validated-form';
import { changeBankAccount } from '@/modules/money/services/payouts-api';
import type { PayoutAccount } from '@/modules/money/types/services';

export const ChangeAccountForm = ({
  account: { accountLast4, status },
}: {
  account: PayoutAccount;
}) => {
  const router = useRouter();
  const { form, errors, change, validate } = useValidatedForm(EMPTY_BANK, validateBank);
  const { busy, failure, run, clearError } = useAction();
  const [isConfirming, setIsConfirming] = useState(false);
  const bank = toBankDetails(form);
  const newLast4 = bank.accountNumber.slice(-4);

  const askToConfirm = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearError();
    if (validate(event.currentTarget)) {
      setIsConfirming(true);
    }
  };
  const save = async () => {
    const isChanged = await run(
      () => changeBankAccount(bank),
      changeAccountMessages(newLast4, accountLast4),
      { navigate: () => router.replace(`${ROUTE.PAYOUTS}?saved=${ACCOUNT_SAVED.CHANGED}`) },
    );
    // What has to be corrected lies behind the question
    if (!isChanged) {
      setIsConfirming(false);
    }
  };
  return (
    <AccountForm
      buttonLabel="Change bank account"
      busy={busy}
      problem={failure === null ? null : changeAccountProblem(failure, accountLast4)}
      onSubmit={askToConfirm}
    >
      <p className="text-lg">The account ending {accountLast4} stays in use until you save.</p>
      {status === PAYOUT_ACCOUNT_STATUS.NEEDS_ATTENTION && (
        <Notice tone={NOTICE_TONE.CAREFUL} title="Are your bank details right already?">
          Then the trouble is with your PAN or legal name. They cannot be changed here yet. Your
          money waits, and stays yours.
        </Notice>
      )}
      <div className="grid gap-5">
        <BankFields form={form} errors={errors} onChange={change} />
      </div>
      <ConfirmDialog
        open={isConfirming}
        title={`Send payouts to the account ending ${newLast4}?`}
        body={`Every owner gets an email about this, and no payout leaves for ${PAYOUT_COOLING_HOURS} hours.`}
        confirmLabel="Change bank account"
        cancelLabel="Keep the old one"
        busy={busy}
        onConfirm={() => void save()}
        onCancel={() => setIsConfirming(false)}
      />
    </AccountForm>
  );
};
