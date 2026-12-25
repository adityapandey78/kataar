import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { PERMISSION } from '@kataar/shared';
import { Cross, Return } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { Panel, Row, Rows } from '@/common/components/panel';
import { ActionLink, ConfirmButton, focusLost, TextButton } from '@/common/components/text-button';
import { LoadError, Waiting } from '@/common/components/waiting';
import { NOTICE_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { formatCount, formatMoney, plural } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { REFRESH_MS, useAnswer } from '@/common/hooks/use-answer';
import type { Show } from '@/common/types/services';
import {
  askToCancel,
  howFar,
  isOneDate,
  passGoesFirst,
  tryAgainWords,
} from '@/modules/shows/helpers/cancel-words';
import { eventCancelled, refundsTriedAgain } from '@/modules/shows/helpers/says';
import { cancellationQuestion, cancelShow, retryRefunds } from '@/modules/shows/services/shows-api';
import type { Cancellation } from '@/modules/shows/types/services';

/** While money is on its way back. */
const UNDERWAY_MS = 3_000;

/** The way to call an event off, at the end of its page, for those who may both end it and send money back. */
export const CancelEvent = ({ show, onChanged }: { show: Show; onChanged(): Promise<unknown> }) => {
  const { can } = useAccount();
  return (
    can(PERMISSION.CATALOG_WRITE) &&
    can(PERMISSION.ORDER_REFUND) && <Asked show={show} onChanged={onChanged} />
  );
};

const Asked = ({ show, onChanged }: { show: Show; onChanged(): Promise<unknown> }) => {
  const { data, error, reload } = useAnswer(cancellationQuestion(show.id));
  const what = isOneDate(show) ? 'this date' : 'this event';
  const passFirst = data?.passFirst ?? null;
  // The question went away because the pass goes first, so whoever had it open goes on from the way there
  const toPass = useRef<HTMLAnchorElement>(null);
  const couldAsk = useRef(false);
  useEffect(() => {
    if (passFirst && couldAsk.current && focusLost()) {
      toPass.current?.focus();
    }
    couldAsk.current = data !== undefined && !passFirst;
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
            {...askToCancel(show, data)}
            keep="Keep it"
            onAsk={reload}
            onConfirm={cancel}
            says={eventCancelled(show.name)}
          >
            {`Cancel ${what}`}
          </ConfirmButton>
        )}
        {data && passFirst && (
          <>
            <p className="mt-3 max-w-xl">{passGoesFirst(data.passHolders)}</p>
            <ActionLink ref={toPass} href={`${ROUTE.EVENTS}/${passFirst}`}>
              Open the pass
            </ActionLink>
          </>
        )}
      </div>
    </Panel>
  );
};

/** What has become of the money of an event that is cancelled. Only for those who may see orders. */
export const RefundsUnderway = ({ eventId }: { eventId: string }) => {
  const { can } = useAccount();
  return can(PERMISSION.ORDER_READ) && <Progress eventId={eventId} />;
};

const Progress = ({ eventId }: { eventId: string }) => {
  const { can } = useAccount();
  const [triedAgain, setTriedAgain] = useState(false);
  // What the page remembers is what the question before the cancelling knew, and that says that nobody gets anything
  const { data, error, reload } = useAnswer(cancellationQuestion(eventId), {
    fresh: true,
    every: (known) => (triedAgain || (known?.refunds.underway ?? 0) > 0 ? UNDERWAY_MS : REFRESH_MS),
  });
  const { busy, error: failure, run } = useAction();
  // The button goes away with the last refused one, and whoever pressed it hears how far it is now
  const howFarItIs = useRef<HTMLParagraphElement>(null);
  const isNoneRefused = data?.refunds.refused === 0;
  useEffect(() => {
    if (triedAgain && isNoneRefused && focusLost()) {
      howFarItIs.current?.focus();
    }
  }, [triedAgain, isNoneRefused]);
  if (!data) {
    return (
      <Panel title="Refunds">
        <Waiting what="the refunds" error={error} onRetry={reload} />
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
          <p ref={howFarItIs} tabIndex={-1} className="max-w-xl text-lg leading-snug">
            {howFar(refunds)}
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
                  {tryAgainWords(refunds.refused)}
                </TextButton>
              )}
              <ActionLink
                href={`${ROUTE.ORDERS}?${new URLSearchParams({ eventId, status: 'refused' })}`}
              >
                Open the refused ones
              </ActionLink>
            </div>
          )}
          {failure && <Notice tone={NOTICE_TONE.FAILED}>{failure}</Notice>}
        </div>
      </Panel>
      {outside.count > 0 && <Outside eventId={eventId} outside={outside} />}
    </div>
  );
};

/** Cash and the like: nobody but the organizer can give it back. */
const Outside = ({
  eventId,
  outside: { count, totalMinor, currency, orders },
}: {
  eventId: string;
  outside: Cancellation['outside'];
}) => {
  const money = (minor: number) => formatMoney(minor, currency ?? 'INR');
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
          href={`${ROUTE.ORDERS}?${new URLSearchParams({ eventId, status: 'cancelled' })}`}
        >
          All {formatCount(count)} orders
        </ActionLink>
      )}
    </Panel>
  );
};
