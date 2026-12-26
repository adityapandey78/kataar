import type { ReactNode, SubmitEvent } from 'react';
import { PAYOUT_COOLING_HOURS } from '@kataar/shared';
import { Button, ButtonLink } from '@/common/components/button';
import { Notice } from '@/common/components/notice';
import { ActionLink } from '@/common/components/text-button';
import { NOTICE_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import type { AccountProblem } from '@/modules/money/types/helpers';

export const AccountForm = ({
  buttonLabel,
  busy,
  problem,
  onSubmit,
  children,
}: {
  buttonLabel: string;
  busy: boolean;
  problem: AccountProblem | null;
  onSubmit(event: SubmitEvent<HTMLFormElement>): void;
  children: ReactNode;
}) => (
  <form noValidate autoComplete="off" onSubmit={onSubmit} className="grid max-w-xl gap-10">
    {children}
    <div className="grid gap-4">
      {problem && (
        <Notice
          tone={NOTICE_TONE.FAILED}
          title={problem.title}
          action={
            problem.mustCheckPayouts && <ButtonLink href={ROUTE.PAYOUTS}>Open Payouts</ButtonLink>
          }
        >
          {problem.text}
        </Notice>
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button type="submit" busy={busy}>
          {buttonLabel}
        </Button>
        <ActionLink href={ROUTE.PAYOUTS}>Not now</ActionLink>
      </div>
      <p className="text-[0.9375rem] text-mute">
        Every owner gets an email about this, and no payout leaves for {PAYOUT_COOLING_HOURS} hours.
      </p>
    </div>
  </form>
);
