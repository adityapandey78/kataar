import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { PERMISSION } from '@kataar/shared';
import { Cross, Return } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { Panel, Row, Rows } from '@/common/components/panel';
import { ActionLink, ConfirmButton, TextButton } from '@/common/components/text-button';
import { LoadError, LoadingOrError } from '@/common/components/waiting';
import { CURRENCY } from '@/common/constants/currency';
import { NOTICE_TONE } from '@/common/constants/looks';
import { ORDER_FILTER } from '@/common/constants/order-filter';
import { ROUTE } from '@/common/constants/routes';
import { isFocusLost } from '@/common/helpers/focus';
import { formatCount, formatMoney, plural } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { REFRESH_MS, useApiQuery } from '@/common/hooks/use-api-query';
import type { Show } from '@/common/types/services';
import {
  cancelPassFirstText,
  cancelQuestion,
  isDateOfSeries,
  refundProgressText,
  retryRefundsLabel,
} from '@/modules/shows/helpers/cancel-text';
import { eventCancelled, refundsTriedAgain } from '@/modules/shows/helpers/show-messages';
import { cancellationQuery, cancelShow, retryRefunds } from '@/modules/shows/services/shows-api';
import type { Cancellation } from '@/modules/shows/types/services';

const REFUND_PROGRESS_REFRESH_MS = 3_000;

export const CancelEvent = ({ show, onChanged }: { show: Show; onChanged(): Promise<unknown> }) => {
  const { can } = useAccount();
  return (
    can(PERMISSION.CATALOG_WRITE) &&
    can(PERMISSION.ORDER_REFUND) && <CancelPanel show={show} onChanged={onChanged} />
  );
};

const CancelPanel = ({ show, onChanged }: { show: Show; onChanged(): Promise<unknown> }) => {
  const { data, error, reload } = useApiQuery(cancellationQuery(show.id));
  const what = isDateOfSeries(show) ? 'this date' : 'this event';
  const passFirst = data?.passFirst ?? null;
  // The question went away because the pass goes first, so whoever had it open goes on from the way there
  const passLinkRef = useRef<HTMLAnchorElement>(null);
  const couldCancel = useRef(false);
  useEffect(() => {
    if (passFirst && couldCancel.current && isFocusLost()) {
      passLinkRef.current?.focus();
    }
    couldCancel.current = data !== undefined && !passFirst;
  }, [data, passFirst]);
  const cancel = () =>
    cancelShow(show.id).then(onChanged, (refused: unknown) => {
      // Somebody may have cancelled the other dates since, and then this shows what has to go first
      void reload();
      throw refused;
    });
  return (
    <Panel title={`Cancel ${what}`}>
      <div className="border-t border-line pt-4">
        <p className="max-w-xl text-mute">{`Sales and tickets end at once. Everybody with a ticket whom we can write to gets an email, and whoever paid for it through Kataar gets all of it back.`}</p>
        {error && !data && <LoadError onRetry={reload}>{error}</LoadError>}
        {data && !passFirst && (
          <ConfirmButton
            danger
            icon={<Cross />}
            {...cancelQuestion(show, data)}
            cancelLabel="Keep it"
            onAsk={reload}
            onConfirm={cancel}
            messages={eventCancelled(show.name)}
          >
            {`Cancel ${what}`}
          </ConfirmButton>
        )}
        {data && passFirst && (
          <>
            <p className="mt-3 max-w-xl">{cancelPassFirstText(data.passHolders)}</p>
            <ActionLink ref={passLinkRef} href={`${ROUTE.EVENTS}/${passFirst}`}>
              Open the pass
            </ActionLink>
          </>
        )}
      </div>
    </Panel>
  );
};

export const RefundsUnderway = ({ eventId }: { eventId: string }) => {
  const { can } = useAccount();
  return can(PERMISSION.ORDER_READ) && <RefundPanels eventId={eventId} />;
};

const RefundPanels = ({ eventId }: { eventId: string }) => {
  const { can } = useAccount();
  const [triedAgain, setTriedAgain] = useState(false);
  // What the page remembers is what the question before the cancelling knew, and that says that nobody gets anything
  const { data, error, reload } = useApiQuery(cancellationQuery(eventId), {
    skipCache: true,
    refetchInterval: (known) =>
      triedAgain || (known?.refunds.underway ?? 0) > 0 ? REFUND_PROGRESS_REFRESH_MS : REFRESH_MS,
  });
  const { busy, error: failure, run } = useAction();
  // The button goes away with the last refused one, and whoever pressed it hears how far it is now
  const progressRef = useRef<HTMLParagraphElement>(null);
  const isNoneRefused = data?.refunds.refused === 0;
  useEffect(() => {
    if (triedAgain && isNoneRefused && isFocusLost()) {
      progressRef.current?.focus();
    }
  }, [triedAgain, isNoneRefused]);
  if (!data) {
    return (
      <Panel title="Refunds">
        <LoadingOrError what="the refunds" error={error} onRetry={reload} />
      </Panel>
    );
  }
  const { refunds, outside } = data;
  const tryAgain = () =>
    retryRefunds(eventId)
      .then(() => setTriedAgain(true))
      .finally(reload);
  return (
    <div className="grid gap-14">
      <Panel
        title="Refunds"
        aside={
          refunds.total > 0 && `${formatCount(refunds.refunded)} of ${formatCount(refunds.total)}`
        }
      >
        <div className="border-t border-line pt-4">
          <p ref={progressRef} tabIndex={-1} className="max-w-xl text-lg leading-snug">
            {refundProgressText(refunds)}
          </p>
          {refunds.refused > 0 && (
            <div className="flex flex-wrap gap-x-8">
              {can(PERMISSION.ORDER_REFUND) && (
                <TextButton
                  busy={busy}
                  onClick={() =>
                    void run(tryAgain, refundsTriedAgain(plural(refunds.refused, 'refund')))
                  }
                >
                  <Return />
                  {retryRefundsLabel(refunds.refused)}
                </TextButton>
              )}
              <ActionLink
                href={`${ROUTE.ORDERS}?${new URLSearchParams({ eventId, status: ORDER_FILTER.REFUND_REFUSED })}`}
              >
                Open the refused ones
              </ActionLink>
            </div>
          )}
          {failure && <Notice tone={NOTICE_TONE.FAILED}>{failure}</Notice>}
        </div>
      </Panel>
      {outside.count > 0 && <RefundsOutsideKataar eventId={eventId} outside={outside} />}
    </div>
  );
};

const RefundsOutsideKataar = ({
  eventId,
  outside: { count, totalMinor, currency, orders },
}: {
  eventId: string;
  outside: Cancellation['outside'];
}) => {
  const money = (minor: number) => formatMoney(minor, currency ?? CURRENCY);
  return (
    <Panel title="You give this back yourself" aside={money(totalMinor)}>
      <p className="mb-3 max-w-xl text-mute">
        {plural(count, 'order')} not paid through Kataar. We have written to those with an account,
        and to those who left an address at the box office.
      </p>
      <Rows>
        {orders.map(({ id, reference, tickets, totalMinor: paid }) => (
          <Row
            key={id}
            title={
              <Link href={`${ROUTE.ORDERS}/${id}`} className="underline underline-offset-3">
                Order {reference}
              </Link>
            }
            detail={plural(tickets, 'ticket')}
            action={<span className="figures font-bold">{money(paid)}</span>}
          />
        ))}
      </Rows>
      {count > orders.length && (
        <ActionLink
          href={`${ROUTE.ORDERS}?${new URLSearchParams({ eventId, status: ORDER_FILTER.CANCELLED })}`}
        >
          All {formatCount(count)} orders
        </ActionLink>
      )}
    </Panel>
  );
};
