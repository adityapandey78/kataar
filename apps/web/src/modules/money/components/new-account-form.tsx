'use client';
import { useRouter } from 'next/navigation';
import type { SubmitEvent } from 'react';
import { Panel } from '@/common/components/panel';
import { ROUTE } from '@/common/constants/routes';
import { useAction } from '@/common/hooks/use-action';
import { AccountForm } from '@/modules/money/components/account-form';
import { BankFields, BusinessFields } from '@/modules/money/components/payee-fields';
import { ACCOUNT_SAVED } from '@/modules/money/constants/saved';
import { setUpPayoutsMessages, setUpProblem } from '@/modules/money/helpers/money-messages';
import { EMPTY_PAYEE, toPayee, validatePayee } from '@/modules/money/helpers/payee-form';
import { useValidatedForm } from '@/modules/money/hooks/use-validated-form';
import { setUpPayouts } from '@/modules/money/services/payouts-api';

export const NewAccountForm = () => {
  const router = useRouter();
  const { form, errors, change, validate } = useValidatedForm(EMPTY_PAYEE, validatePayee);
  const { busy, failure, run } = useAction();
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validate(event.currentTarget)) {
      return;
    }
    void run(() => setUpPayouts(toPayee(form)), setUpPayoutsMessages, {
      navigate: () => router.replace(`${ROUTE.PAYOUTS}?saved=${ACCOUNT_SAVED.NEW}`),
    });
  };
  return (
    <AccountForm
      buttonLabel="Send to Razorpay"
      busy={busy}
      problem={failure === null ? null : setUpProblem(failure)}
      onSubmit={submit}
    >
      <p className="text-lg">
        Razorpay pays you, so it needs to know who you are.{' '}
        <strong>We pass your PAN and account number on to Razorpay and do not keep them.</strong> We
        keep the account holder&apos;s name and the last 4 digits.
      </p>
      <Panel title="Who you are">
        <div className="grid gap-5 border-t border-line pt-5">
          <BusinessFields form={form} errors={errors} onChange={change} />
        </div>
      </Panel>
      <Panel title="Your bank">
        <div className="grid gap-5 border-t border-line pt-5">
          <BankFields form={form} errors={errors} onChange={change} />
        </div>
      </Panel>
    </AccountForm>
  );
};
