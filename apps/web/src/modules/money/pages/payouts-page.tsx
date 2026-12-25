'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  canPayOut,
  MIN_PAYOUT_MINOR,
  PAYOUT_ACCOUNT_STATUS,
  PAYOUT_CURRENCY,
  PAYOUT_DELAY_DAYS,
  PERMISSION,
} from '@kataar/shared';
import { Amount } from '@/common/components/amount';
import { ButtonLink } from '@/common/components/button';
import { Help } from '@/common/components/controls';
import { Empty } from '@/common/components/empty';
import { Edit } from '@/common/components/icons';
import { NoAccess } from '@/common/components/no-access';
import { Notice } from '@/common/components/notice';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { NothingYet, Panel, Row, Rows, RowsBlank } from '@/common/components/panel';
import { Strokes } from '@/common/components/strokes';
import { ActionLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { EMPTY_REASON, NOTICE_TONE } from '@/common/constants/looks';
import { SIGN } from '@/common/constants/moods';
import { ROUTE } from '@/common/constants/routes';
import { formatMoney } from '@/common/helpers/format';
import { payoutDay } from '@/common/helpers/payout-day';
import { useAccount } from '@/common/hooks/use-account';
import { useAnswer } from '@/common/hooks/use-answer';
import { MoneyTabs } from '@/modules/money/components/money-tabs';
import { PayoutRows } from '@/modules/money/components/payout-rows';
import { ACCOUNT_SAVED } from '@/modules/money/constants/saved';
import { isCooling, outlook } from '@/modules/money/helpers/outlook';
import { accountRefused, noAccountYet, savedWords } from '@/modules/money/helpers/says';
import { payoutsQuestion } from '@/modules/money/services/payouts-api';
import type { Account, Payouts } from '@/modules/money/types/services';

const ACCOUNT_PAGE = ROUTE.PAYOUT_ACCOUNT;

const COLUMNS = 'grid grid-cols-1 items-start gap-x-16 gap-y-14 lg:grid-cols-2';

export const PayoutsPage = () => {
  return useAccount().can(PERMISSION.PAYOUT_READ) ? <Overview /> : <NoAccess to="payouts" />;
};

const Overview = () => {
  const mayManage = useAccount().can(PERMISSION.PAYOUT_ACCOUNT_MANAGE);
  const { data, error, reload } = useAnswer(payoutsQuestion);
  return (
    <Page showId={data?.upcoming[0]?.event.id}>
      <PageTitle>Money</PageTitle>
      <MoneyTabs />
      {(error || !data) && (
        <Waiting what="your payouts" error={error} onRetry={reload} lead>
          <div className={COLUMNS}>
            <Panel title="Not paid out yet">
              <p className="display text-[6rem]">
                <Strokes w="3em" />
              </p>
              <p className="mt-4 text-lg">
                <Strokes w="34ch" />
              </p>
            </Panel>
            <Panel title="Payouts">
              <RowsBlank rows={3} />
            </Panel>
          </div>
        </Waiting>
      )}
      {data && (
        <div className="grid gap-12">
          <Saved account={data.account} now={data.now} />
          <NeedsYou view={data} mayManage={mayManage} />
          <div className={COLUMNS}>
            <div className="grid min-w-0 gap-14">
              <NotPaidYet view={data} />
              {data.elsewhere.length > 0 && <Elsewhere amounts={data.elsewhere} />}
            </div>
            <div className="grid min-w-0 gap-14">
              <Panel
                title="Payouts"
                help={
                  <Help about="a payout">
                    One transfer from Kataar to your bank, made in the morning, for every event
                    whose money is ready.
                  </Help>
                }
              >
                {data.payouts.length > 0 ? (
                  <PayoutRows payouts={data.payouts} />
                ) : (
                  <NothingYet title="No payouts yet" />
                )}
              </Panel>
              {data.account && <BankAccount account={data.account} mayManage={mayManage} />}
            </div>
          </div>
        </div>
      )}
    </Page>
  );
};

/** What the page for the bank account says when it sends someone back here. */
const Saved = ({ account, now }: { account: Account | null; now: string }) => {
  const saved = useSearchParams().get('saved');
  if (!account || !saved || !isCooling(account, now)) {
    return null;
  }
  const { title, text } = savedWords(account, saved === ACCOUNT_SAVED.NEW);
  return (
    <Notice title={title} mark={SIGN.MONEY}>
      {text}
    </Notice>
  );
};

const NeedsYou = ({
  view: { account, ...view },
  mayManage,
}: {
  view: Payouts;
  mayManage: boolean;
}) => {
  const { active } = useAccount();
  const { amountMinor } = outlook({ account, ...view });
  if (!account) {
    return (
      <Notice
        tone={NOTICE_TONE.CAREFUL}
        {...noAccountYet(amountMinor, active.name, mayManage)}
        action={mayManage && <ButtonLink href={ACCOUNT_PAGE}>Set up payouts</ButtonLink>}
      />
    );
  }
  if (account.status !== PAYOUT_ACCOUNT_STATUS.NEEDS_ATTENTION) {
    return null;
  }
  return (
    <Notice
      tone={NOTICE_TONE.FAILED}
      {...accountRefused(amountMinor, active.name, mayManage)}
      action={mayManage && <ButtonLink href={ACCOUNT_PAGE}>Check details</ButtonLink>}
    />
  );
};

const NotPaidYet = ({ view }: { view: Payouts }) => {
  if (view.upcoming.length === 0 && view.payouts.length === 0) {
    return (
      <Empty line={EMPTY_REASON.NOTHING_YET} title="Nothing to pay out yet">
        It adds up here from the first paid ticket.
      </Empty>
    );
  }
  const { amountMinor, text } = outlook(view);
  return (
    <div className="grid gap-10">
      <Panel title="Not paid out yet">
        <Amount minor={amountMinor} currency={PAYOUT_CURRENCY} max={6} />
        <p className="mt-4 text-lg">{text}</p>
      </Panel>
      {view.upcoming.length > 0 && (
        <Panel title="Coming up">
          <ul className="divide-y divide-line border-y border-line">
            {view.upcoming.map(({ event, amountMinor: owed, payableAt, stopped }) => (
              <li key={event.id}>
                <Link
                  href={`${ROUTE.EVENTS}/${event.id}`}
                  className="row-link flex items-baseline justify-between gap-5 py-3.5"
                >
                  <span className="min-w-0">
                    <span className="block text-[1.0625rem] font-bold break-words">
                      {event.name}
                    </span>
                    <span className="text-mute">
                      {whenPaid(payableAt, canPayOut(stopped, owed), view.now)}
                    </span>
                  </span>
                  <span className="figures shrink-0 text-right font-bold">
                    {formatMoney(owed, PAYOUT_CURRENCY)}
                    {payableAt > view.now && <span className="font-normal text-mute"> so far</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[0.9375rem] leading-snug text-mute">
            Money for an event can leave {PAYOUT_DELAY_DAYS} days after it ends. Everything that is
            due goes in one transfer a day. Refunds given after that are taken from the next payout.
            Less than {formatMoney(MIN_PAYOUT_MINOR, PAYOUT_CURRENCY)} waits for the next event.
          </p>
        </Panel>
      )}
    </div>
  );
};

const whenPaid = (payableAt: string, may: boolean, now: string): string => {
  if (!may) {
    return 'Waits until Kataar has settled something with this event';
  }
  return payableAt > now
    ? `Can leave from ${payoutDay(payableAt)}`
    : `Due since ${payoutDay(payableAt)}`;
};

const Elsewhere = ({ amounts }: { amounts: Payouts['elsewhere'] }) => {
  return (
    <Panel title="Not part of automatic payouts">
      <div className="border-t border-line pt-4">
        {amounts.map(({ currency, amountMinor }) => (
          <p key={currency} className="figures text-lg font-bold">
            {formatMoney(amountMinor, currency)}
          </p>
        ))}
        <p className="mt-2 text-mute">
          This is yours, but it was taken through Stripe or in another currency. Automatic payouts
          cover only rupees taken through Razorpay.
        </p>
      </div>
    </Panel>
  );
};

const ACCOUNT_STATE: Readonly<Record<Account['status'], string>> = {
  [PAYOUT_ACCOUNT_STATUS.CHECKING]:
    'Razorpay is checking these details. We ask once a day, and cannot say how long it takes.',
  [PAYOUT_ACCOUNT_STATUS.ACTIVE]: 'Ready for payouts',
  [PAYOUT_ACCOUNT_STATUS.NEEDS_ATTENTION]: 'Needs correct details',
};

const BankAccount = ({
  account: { holderName, accountLast4, status },
  mayManage,
}: {
  account: Account;
  mayManage: boolean;
}) => {
  return (
    <Panel title="Bank account">
      <Rows>
        <Row
          title={`${holderName}, account ending ${accountLast4}`}
          detail={ACCOUNT_STATE[status]}
          action={
            mayManage && (
              <ActionLink href={ACCOUNT_PAGE}>
                <Edit />
                Change bank account
              </ActionLink>
            )
          }
        />
      </Rows>
    </Panel>
  );
};
