'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { MIN_PAYOUT_MINOR, PAYOUT_CURRENCY, PAYOUT_DELAY_DAYS } from '@kataar/shared';
import { Amount } from '@/common/components/amount';
import { ButtonLink } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { NoAccess } from '@/common/components/no-access';
import { Notice } from '@/common/components/notice';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { NothingYet, Panel, Row, Rows, RowsBlank } from '@/common/components/panel';
import { Strokes } from '@/common/components/strokes';
import { ActionLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { formatMoney } from '@/common/helpers/format';
import { payoutDay } from '@/common/helpers/payout-day';
import { useAccount } from '@/common/hooks/use-account';
import { useLoaded } from '@/common/hooks/use-loaded';
import { MoneyTabs } from '@/modules/money/components/money-tabs';
import { PayoutRows } from '@/modules/money/components/payout-rows';
import { coolingEndsText, isCooling, outlook } from '@/modules/money/helpers/outlook';
import { type Account, fetchPayouts, type Payouts } from '@/modules/money/services/payouts-api';

const ACCOUNT_PAGE = '/dashboard/money/payouts/account';

const COLUMNS = 'grid grid-cols-1 items-start gap-x-16 gap-y-14 lg:grid-cols-2';

export function PayoutsPage() {
  return useAccount().can('payout.read') ? <Overview /> : <NoAccess to="payouts" />;
}

function Overview() {
  const mayManage = useAccount().can('payout_account.manage');
  const { data, error, reload } = useLoaded(fetchPayouts);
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
          <NeedsYou account={data.account} mayManage={mayManage} />
          <div className={COLUMNS}>
            <div className="grid min-w-0 gap-14">
              <NotPaidYet view={data} />
              {data.elsewhere.length > 0 && <Elsewhere amounts={data.elsewhere} />}
            </div>
            <div className="grid min-w-0 gap-14">
              <Panel title="Payouts">{data.payouts.length > 0 ? <PayoutRows payouts={data.payouts} /> : <NothingYet title="No payouts yet" />}</Panel>
              {data.account && <BankAccount account={data.account} mayManage={mayManage} />}
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}

/** What the page for the bank account says when it sends someone back here. */
function Saved({ account, now }: { account: Account | null; now: string }) {
  const saved = useSearchParams().get('saved');
  if (!account || !saved || !isCooling(account, now)) return null;
  return (
    <output>
      <Notice>
        {saved === 'new' && account.status === 'checking' && 'Sent. Razorpay is checking your details.'}
        {saved === 'new' && account.status !== 'checking' && `Sent. No payout leaves before ${coolingEndsText(account)}.`}
        {saved !== 'new' && `Changed. No payout leaves before ${coolingEndsText(account)}.`}
      </Notice>
    </output>
  );
}

function NeedsYou({ account, mayManage }: { account: Account | null; mayManage: boolean }) {
  if (!account) {
    if (!mayManage) return <Notice>There is no bank account yet. Only an owner can add one.</Notice>;
    return (
      <Notice>
        <p className="mb-3">Tell us where to send your money.</p>
        <ButtonLink href={ACCOUNT_PAGE}>Set up payouts</ButtonLink>
      </Notice>
    );
  }
  if (account.status !== 'needs_attention') return null;
  if (!mayManage) return <Notice error>Razorpay will not pay this account yet. An owner has to check the bank details.</Notice>;
  return (
    <Notice error>
      <p className="mb-3">Razorpay will not pay this account yet. Check the bank details and send them again.</p>
      <ButtonLink href={ACCOUNT_PAGE}>Check details</ButtonLink>
    </Notice>
  );
}

function NotPaidYet({ view }: { view: Payouts }) {
  if (view.upcoming.length === 0 && view.payouts.length === 0) {
    return (
      <Empty line="none" title="Nothing to pay out yet">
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
            {view.upcoming.map(({ event, amountMinor: owed, payableAt }) => (
              <li key={event.id}>
                <Link href={`/dashboard/shows/${event.id}`} className="row-link flex items-baseline justify-between gap-5 py-3.5">
                  <span className="min-w-0">
                    <span className="block text-[1.0625rem] font-bold break-words">{event.name}</span>
                    <span className="text-mute">{payableAt > view.now ? `Can leave from ${payoutDay(payableAt)}` : `Due since ${payoutDay(payableAt)}`}</span>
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
            Money for an event can leave {PAYOUT_DELAY_DAYS} days after it starts. Everything that is due goes in one transfer a day. Refunds given after that are taken from the next payout. Less than {formatMoney(MIN_PAYOUT_MINOR, PAYOUT_CURRENCY)}{' '}
            waits for the next event.
          </p>
        </Panel>
      )}
    </div>
  );
}

function Elsewhere({ amounts }: { amounts: Payouts['elsewhere'] }) {
  return (
    <Panel title="Not part of automatic payouts">
      <div className="border-t border-line pt-4">
        {amounts.map(({ currency, amountMinor }) => (
          <p key={currency} className="figures text-lg font-bold">
            {formatMoney(amountMinor, currency)}
          </p>
        ))}
        <p className="mt-2 text-mute">This is yours, but it was taken through Stripe or in another currency. Automatic payouts cover only rupees taken through Razorpay.</p>
      </div>
    </Panel>
  );
}

const ACCOUNT_STATE: Readonly<Record<Account['status'], string>> = {
  checking: 'Razorpay is checking these details. We ask once a day, and cannot say how long it takes.',
  active: 'Ready for payouts',
  needs_attention: 'Needs correct details',
};

function BankAccount({ account: { holderName, accountLast4, status }, mayManage }: { account: Account; mayManage: boolean }) {
  return (
    <Panel title="Bank account">
      <Rows>
        <Row title={`${holderName}, account ending ${accountLast4}`} detail={ACCOUNT_STATE[status]} action={mayManage && <ActionLink href={ACCOUNT_PAGE}>Change bank account</ActionLink>} />
      </Rows>
    </Panel>
  );
}
