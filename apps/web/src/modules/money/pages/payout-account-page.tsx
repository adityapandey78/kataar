'use client';
import { useRouter } from 'next/navigation';
import { type ReactNode, type SubmitEvent, useState } from 'react';
import { PAYOUT_ACCOUNT_STATUS, PAYOUT_COOLING_HOURS, PERMISSION } from '@kataar/shared';
import { Button, ButtonLink } from '@/common/components/button';
import { ConfirmDialog } from '@/common/components/dialog';
import { NoAccess } from '@/common/components/no-access';
import { Notice } from '@/common/components/notice';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { FieldsBlank, Panel } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { NOTICE_TONE } from '@/common/constants/looks';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useAnswer } from '@/common/hooks/use-answer';
import { BankFields, WhoFields } from '@/modules/money/components/payee-fields';
import { ACCOUNT_SAVED } from '@/modules/money/constants/saved';
import {
  bankOf,
  bankProblems,
  EMPTY_BANK,
  EMPTY_PAYEE,
  payeeOf,
  payeeProblems,
} from '@/modules/money/helpers/payee-form';
import {
  changeSays,
  PAYOUTS,
  setUpSays,
  whyNotChanged,
  whyNotSent,
} from '@/modules/money/helpers/says';
import { changeBank, payoutsQuestion, setUpPayouts } from '@/modules/money/services/payouts-api';
import type { NotTaken, Problems } from '@/modules/money/types/helpers';
import type { Account } from '@/modules/money/types/services';

export const PayoutAccountPage = () => {
  return useAccount().can(PERMISSION.PAYOUT_ACCOUNT_MANAGE) ? (
    <Setup />
  ) : (
    <NoAccess cannot="set up payouts" who="Only an owner can." />
  );
};

const Setup = () => {
  const { data, error, reload } = useAnswer(payoutsQuestion, { fresh: true });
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
};

/** What was typed, and what is wrong with it once someone tried to send it. */
const useForm = <T extends object>(empty: T, check: (form: T) => Problems<T>) => {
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
      if (!fine) {
        setTimeout(() => element.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      }
      return fine;
    },
  };
};

const NewPayee = () => {
  const router = useRouter();
  const { form, problems, change, ready } = useForm(EMPTY_PAYEE, payeeProblems);
  const { busy, failure, run } = useAction();
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (ready(event.currentTarget)) {
      void run(() => setUpPayouts(payeeOf(form)), setUpSays, {
        leave: () => router.replace(`${PAYOUTS}?saved=${ACCOUNT_SAVED.NEW}`),
      });
    }
  };
  return (
    <Form
      onSubmit={submit}
      button="Send to Razorpay"
      busy={busy}
      problem={failure === null ? null : whyNotSent(failure)}
    >
      <p className="text-lg">
        Razorpay pays you, so it needs to know who you are.{' '}
        <strong>We pass your PAN and account number on to Razorpay and do not keep them.</strong> We
        keep the account holder&apos;s name and the last 4 digits.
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
};

const ChangeBank = ({ account: { accountLast4, status } }: { account: Account }) => {
  const router = useRouter();
  const { form, problems, change, ready } = useForm(EMPTY_BANK, bankProblems);
  const { busy, failure, run, clearError } = useAction();
  const [asking, setAsking] = useState(false);
  const save = async () => {
    const says = changeSays(bankOf(form).accountNumber.slice(-4), accountLast4);
    const changed = await run(() => changeBank(bankOf(form)), says, {
      leave: () => router.replace(`${PAYOUTS}?saved=${ACCOUNT_SAVED.CHANGED}`),
    });
    if (!changed) {
      setAsking(false);
    } // what has to be corrected lies behind the question
  };
  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
        clearError();
        if (ready(event.currentTarget)) {
          setAsking(true);
        }
      }}
      button="Change bank account"
      busy={busy}
      problem={failure === null ? null : whyNotChanged(failure, accountLast4)}
    >
      <p className="text-lg">The account ending {accountLast4} stays in use until you save.</p>
      {status === PAYOUT_ACCOUNT_STATUS.NEEDS_ATTENTION && (
        <Notice tone={NOTICE_TONE.CAREFUL} title="Are your bank details right already?">
          Then the trouble is with your PAN or legal name. They cannot be changed here yet. Your
          money waits, and stays yours.
        </Notice>
      )}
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
        onConfirm={() => void save()}
        onCancel={() => setAsking(false)}
      />
    </Form>
  );
};

const Form = ({
  onSubmit,
  button,
  busy,
  problem,
  children,
}: {
  onSubmit(event: SubmitEvent<HTMLFormElement>): void;
  button: string;
  busy: boolean;
  problem: NotTaken | null;
  children: ReactNode;
}) => {
  return (
    <form noValidate autoComplete="off" onSubmit={onSubmit} className="grid max-w-xl gap-10">
      {children}
      <div className="grid gap-4">
        {problem && (
          <Notice
            tone={NOTICE_TONE.FAILED}
            title={problem.title}
            action={problem.look && <ButtonLink href={PAYOUTS}>Open Payouts</ButtonLink>}
          >
            {problem.text}
          </Notice>
        )}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button type="submit" busy={busy}>
            {button}
          </Button>
          <ActionLink href={PAYOUTS}>Not now</ActionLink>
        </div>
        <p className="text-[0.9375rem] text-mute">
          Every owner gets an email about this, and no payout leaves for {PAYOUT_COOLING_HOURS}{' '}
          hours.
        </p>
      </div>
    </form>
  );
};
