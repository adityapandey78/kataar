'use client';
import { useRouter } from 'next/navigation';
import { type ReactNode, type SubmitEvent, useState } from 'react';
import { PAYOUT_COOLING_HOURS } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { ConfirmDialog } from '@/common/components/dialog';
import { NoAccess } from '@/common/components/no-access';
import { Notice } from '@/common/components/notice';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { FieldsBlank, Panel } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useLoaded } from '@/common/hooks/use-loaded';
import { ApiError } from '@/common/services/api';
import { BankFields, WhoFields } from '@/modules/money/components/payee-fields';
import { bankOf, bankProblems, EMPTY_BANK, EMPTY_PAYEE, payeeOf, payeeProblems, type Problems } from '@/modules/money/helpers/payee-form';
import { type Account, changeBank, fetchPayouts, setUpPayouts } from '@/modules/money/services/payouts-api';

const PAYOUTS = '/dashboard/money/payouts';
/** Trying again by itself could set up a second account, so the person looks first. */
const explain = (error: unknown) => (error instanceof ApiError ? error.message : 'We could not tell whether it was sent. Look at Payouts before you try again.');

export function PayoutAccountPage() {
  return useAccount().can('payout_account.manage') ? <Setup /> : <NoAccess cannot="set up payouts" who="Only an owner can." />;
}

function Setup() {
  const { data, error, reload } = useLoaded(fetchPayouts);
  return (
    <Page>
      <PageTitle>Payouts</PageTitle>
      {!data && (
        <Waiting what="your bank details" error={error} onRetry={reload} lead>
          <div className="max-w-xl">
            <FieldsBlank fields={3} />
          </div>
        </Waiting>
      )}
      {data && (data.account ? <ChangeBank account={data.account} /> : <NewPayee />)}
    </Page>
  );
}

/** What was typed, and what is wrong with it once someone tried to send it. */
function useForm<T extends object>(empty: T, check: (form: T) => Problems<T>) {
  const [form, setForm] = useState(empty);
  const [tried, setTried] = useState(false);
  const problems = tried ? check(form) : {};
  return {
    form,
    problems,
    change: (part: Partial<T>) => setForm((typed) => ({ ...typed, ...part })),
    /** True when it can be sent. Otherwise the first field that needs work has the keyboard. */
    ready: (element: HTMLFormElement) => {
      setTried(true);
      const fine = Object.keys(check(form)).length === 0;
      if (!fine) setTimeout(() => element.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return fine;
    },
  };
}

function NewPayee() {
  const router = useRouter();
  const { form, problems, change, ready } = useForm(EMPTY_PAYEE, payeeProblems);
  const { busy, error, run } = useAction(explain);
  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (ready(event.currentTarget) && (await run(() => setUpPayouts(payeeOf(form))))) router.replace(`${PAYOUTS}?saved=new`);
  };
  return (
    <Form onSubmit={submit} button="Send to Razorpay" {...{ busy, error }}>
      <p className="text-lg">
        Razorpay pays you, so it needs to know who you are. <strong>We pass your PAN and account number on to Razorpay and do not keep them.</strong> We keep the account holder&apos;s name and the last 4 digits.
      </p>
      <Panel title="Who you are">
        <div className="grid gap-5 border-t border-line pt-5">
          <WhoFields {...{ form, problems, change }} />
        </div>
      </Panel>
      <Panel title="Your bank">
        <div className="grid gap-5 border-t border-line pt-5">
          <BankFields {...{ form, problems, change }} />
        </div>
      </Panel>
    </Form>
  );
}

function ChangeBank({ account: { accountLast4, status } }: { account: Account }) {
  const router = useRouter();
  const { form, problems, change, ready } = useForm(EMPTY_BANK, bankProblems);
  const { busy, error, run, clearError } = useAction(explain);
  const [asking, setAsking] = useState(false);
  const save = async () => {
    if (await run(() => changeBank(bankOf(form)))) router.replace(`${PAYOUTS}?saved=changed`);
  };
  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
        clearError();
        if (ready(event.currentTarget)) setAsking(true);
      }}
      button="Change bank account"
      busy={busy}
      error={null}
    >
      <p className="text-lg">The account ending {accountLast4} stays in use until you save.</p>
      {status === 'needs_attention' && <Notice>If your bank details are right, the trouble is with your PAN or legal name. Those cannot be changed here yet.</Notice>}
      <div className="grid gap-5">
        <BankFields {...{ form, problems, change }} />
      </div>
      <ConfirmDialog
        open={asking}
        title={`Send payouts to the account ending ${bankOf(form).accountNumber.slice(-4)}?`}
        body={`Every owner gets an email about this, and no payout leaves for ${PAYOUT_COOLING_HOURS} hours.`}
        confirmLabel="Change bank account"
        cancelLabel="Keep the old one"
        busy={busy}
        error={error}
        onConfirm={() => void save()}
        onCancel={() => setAsking(false)}
      />
    </Form>
  );
}

function Form({ onSubmit, button, busy, error, children }: { onSubmit(event: SubmitEvent<HTMLFormElement>): void; button: string; busy: boolean; error: string | null; children: ReactNode }) {
  return (
    <form noValidate autoComplete="off" onSubmit={onSubmit} className="grid max-w-xl gap-10">
      {children}
      <div className="grid gap-4">
        {error && <Notice error>{error}</Notice>}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button type="submit" busy={busy}>
            {button}
          </Button>
          <ActionLink href={PAYOUTS}>Not now</ActionLink>
        </div>
        <p className="text-[0.9375rem] text-mute">Every owner gets an email about this, and no payout leaves for {PAYOUT_COOLING_HOURS} hours.</p>
      </div>
    </form>
  );
}
