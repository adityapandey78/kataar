import { formatCount, formatDayTime, formatMoney, people, plural } from '@/common/helpers/format';
import type { Show } from '@/common/types/services';
import type { Refunds } from '@/modules/shows/types/helpers';
import type { Cancellation } from '@/modules/shows/types/services';

/** One date of several, and not the pass for all of them. */
export const isOneDate = ({ seriesId, isPass }: Pick<Show, 'seriesId' | 'isPass'>) =>
  seriesId !== null && !isPass;

const orders = (count: number) => plural(count, 'order');

/** What somebody is asked before it is done. It says whom it reaches and what it does not do. */
export const askToCancel = (
  show: Pick<Show, 'name' | 'startsAt' | 'seriesId' | 'isPass' | 'venue'>,
  { people: count, passHolders, refunds, outside }: Cancellation,
): { title: string; body: string } => {
  const isDate = isOneDate(show);
  const money =
    outside.count > 0
      ? '. Whoever paid through Kataar gets all of it back'
      : ' and all their money back';
  const told = `${people(count)} ${count === 1 ? 'gets' : 'get'} an email now${refunds.total > 0 ? money : ''}.`;
  const body = [
    count > 0 ? told : 'Nobody whom we can write to has a ticket.',
    outside.count > 0 &&
      `${formatMoney(outside.totalMinor, outside.currency ?? 'INR')} of ${orders(outside.count)} was not paid through Kataar, so you give that back yourself.`,
    passHolders > 0 &&
      `${people(passHolders)} with a pass for all dates ${passHolders === 1 ? 'keeps it and gets' : 'keep it and get'} nothing back for this date. We tell them by email too.`,
    isDate && 'The other dates stay as they are.',
    'This cannot be undone.',
  ];
  return {
    title: `Cancel ${isDate ? formatDayTime(show.startsAt, show.venue.timezone) : show.name}?`,
    body: body.filter(Boolean).join(' '),
  };
};

/** Instead of the question, as long as the pass for all dates is not cancelled. */
export const passGoesFirst = (passHolders: number): string => {
  const [who, why] =
    passHolders === 0
      ? ['there is still a pass', '']
      : [
          `${people(passHolders)} ${passHolders === 1 ? 'has' : 'have'} a pass`,
          ', so that they get their money back too',
        ];
  return `This is the last date that is not cancelled, and ${who} for all dates. Cancel the pass first${why}. Then come back and cancel this date.`;
};

export const tryAgainWords = (refused: number) =>
  `Try the ${refused === 1 ? 'refused one' : `${formatCount(refused)} refused ones`} again`;

/** How far the money is on its way back. */
export const howFar = ({ total, refunded, underway, refused }: Refunds): string => {
  if (total === 0) {
    return 'Nobody had paid through Kataar, so there is no money to send back.';
  }
  if (refunded === total) {
    return `${total === 1 ? 'The order is' : `All ${orders(total)} are`} refunded. Banks usually take 5 to 7 working days to show it.`;
  }
  const parts = [
    `${formatCount(refunded)} of ${orders(total)} ${total === 1 ? 'is' : 'are'} refunded.`,
    underway > 0 &&
      `${formatCount(underway)} ${underway === 1 ? 'is' : 'are'} underway. It goes on without you, so you can close this page.`,
    refused > 0 &&
      `${formatCount(refused)} ${refused === 1 ? 'was' : 'were'} refused by the payment company, and ${refused === 1 ? 'needs' : 'need'} you.`,
  ];
  return parts.filter(Boolean).join(' ');
};
