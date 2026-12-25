import { Notice } from '@/common/components/notice';
import { ConfirmButton } from '@/common/components/text-button';
import { NOTICE_TONE } from '@/common/constants/looks';
import { SIGN } from '@/common/constants/moods';
import { formatDayTime, formatMoney, plural } from '@/common/helpers/format';
import { type MovedOrder, movedOrders } from '@/modules/tickets/helpers/moved';
import { givenBack } from '@/modules/tickets/helpers/says';
import { giveBack } from '@/modules/tickets/services/tickets-api';
import type { Ticket } from '@/modules/tickets/types';

interface Props {
  storeSlug: string;
  /** Of one event. */
  tickets: Ticket[];
  now: number;
  onReturned(): Promise<unknown>;
}

/** For whoever bought tickets before the event was moved: the old date, and the way out for those who cannot come. */
export const MovedNotice = ({ storeSlug, tickets, now, onReturned }: Props) => {
  const orders = movedOrders(tickets, now);
  if (orders.length === 0) {
    return null;
  }
  const { event } = tickets[0]!;
  const { from } = orders[0]!;
  const open = orders.filter(({ canReturn }) => canReturn);
  const wasOn = from === event.startsAt ? '' : `It was on ${formatDayTime(from, event.timezone)}. `;
  return (
    <Notice
      tone={NOTICE_TONE.CAREFUL}
      mark={SIGN.NOTE}
      title="This event was moved"
      action={
        open.length > 0 && (
          <div className="flex flex-wrap gap-x-6">
            {open.map((order) => (
              <GiveBack
                key={order.bookingId}
                order={order}
                event={event.name}
                alone={open.length === 1}
                onConfirm={() => giveBack(storeSlug, order.bookingId).then(onReturned)}
              />
            ))}
          </div>
        )
      }
    >
      {wasOn}It is now on {formatDayTime(event.startsAt, event.timezone)}, and your tickets are good
      for it.
      {open[0] &&
        ` Can you not come? Give them back by ${formatDayTime(open[0].returnBy!, event.timezone)}${open.some(({ paidMinor }) => paidMinor > 0) ? ' and get all of your money back' : ', so that others can come'}.`}
      {orders.some(({ returnBy }) => returnBy === null) &&
        ' What you paid at the box office only the organizer can give back. Ask them if you cannot come.'}
    </Notice>
  );
};

const GiveBack = ({
  order: { tickets, paidMinor, currency },
  event,
  alone,
  onConfirm,
}: {
  order: MovedOrder;
  event: string;
  /** No other order needs to be told apart. */ alone: boolean;
  onConfirm(): Promise<unknown>;
}) => {
  const money = paidMinor > 0 ? formatMoney(paidMinor, currency) : null;
  const what = plural(tickets, 'ticket');
  return (
    <ConfirmButton
      label={`Give back ${what} for ${event}`}
      title={`Give back ${what}?`}
      body={`${tickets === 1 ? 'It stops' : 'They stop'} working at once, and somebody else can buy ${tickets === 1 ? 'the place' : 'the places'}. ${money ? `You get all of your ${money} back, the way you paid. Banks usually take 5 to 7 working days.` : 'There was nothing to pay, so there is nothing to send back.'} This cannot be undone.`}
      confirmLabel="Give back"
      keep={tickets === 1 ? 'Keep it' : 'Keep them'}
      danger
      onConfirm={onConfirm}
      says={givenBack(event, tickets, money)}
    >
      {alone ? 'Give back' : `Give back ${what}`}
    </ConfirmButton>
  );
};
