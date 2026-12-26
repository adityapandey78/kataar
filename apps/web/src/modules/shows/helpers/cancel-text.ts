import { CURRENCY } from '@/common/constants/currency';
import { formatCount, formatDayTime, formatMoney, people, plural } from '@/common/helpers/format';
import type { Show } from '@/common/types/services';
import type { Refunds } from '@/modules/shows/types/helpers';
import type { Cancellation } from '@/modules/shows/types/services';

export const isDateOfSeries = ({ seriesId, isPass }: Pick<Show, 'seriesId' | 'isPass'>) =>
  seriesId !== null && !isPass;

const orderCount = (count: number) => plural(count, 'order');

export const cancelQuestion = (
  show: Pick<Show, 'name' | 'startsAt' | 'seriesId' | 'isPass' | 'venue'>,
  { people: buyerCount, passHolders, refunds, outside }: Cancellation,
): { title: string; body: string } => {
  const isDate = isDateOfSeries(show);
  const sentences = [
    buyersText(buyerCount, refunds.total > 0, outside.count > 0),
    outside.count > 0 &&
      `${formatMoney(outside.totalMinor, outside.currency ?? CURRENCY)} of ${orderCount(outside.count)} was not paid through Kataar, so you give that back yourself.`,
    passHolders > 0 &&
      `${people(passHolders)} with a pass for all dates ${passHolders === 1 ? 'keeps it and gets' : 'keep it and get'} nothing back for this date. We tell them by email too.`,
    isDate && 'The other dates stay as they are.',
    'This cannot be undone.',
  ];
  return {
    title: `Cancel ${isDate ? formatDayTime(show.startsAt, show.venue.timezone) : show.name}?`,
    body: sentences.filter(Boolean).join(' '),
  };
};

const buyersText = (count: number, hasRefunds: boolean, hasOrdersOutside: boolean): string => {
  if (count === 0) {
    return 'Nobody whom we can write to has a ticket.';
  }
  const email = `${people(count)} ${count === 1 ? 'gets' : 'get'} an email now`;
  if (!hasRefunds) {
    return `${email}.`;
  }
  return hasOrdersOutside
    ? `${email}. Whoever paid through Kataar gets all of it back.`
    : `${email} and all their money back.`;
};

export const cancelPassFirstText = (passHolders: number): string => {
  if (passHolders === 0) {
    return 'This is the last date that is not cancelled, and there is still a pass for all dates. Cancel the pass first. Then come back and cancel this date.';
  }
  return `This is the last date that is not cancelled, and ${people(passHolders)} ${passHolders === 1 ? 'has' : 'have'} a pass for all dates. Cancel the pass first, so that they get their money back too. Then come back and cancel this date.`;
};

export const retryRefundsLabel = (refused: number) =>
  refused === 1
    ? 'Try the refused one again'
    : `Try the ${formatCount(refused)} refused ones again`;

export const refundProgressText = ({ total, refunded, underway, refused }: Refunds): string => {
  if (total === 0) {
    return 'Nobody had paid through Kataar, so there is no money to send back.';
  }
  if (refunded === total) {
    return `${total === 1 ? 'The order is' : `All ${orderCount(total)} are`} refunded. Banks usually take 5 to 7 working days to show it.`;
  }
  const sentences = [
    `${formatCount(refunded)} of ${orderCount(total)} ${total === 1 ? 'is' : 'are'} refunded.`,
    underway > 0 &&
      `${formatCount(underway)} ${underway === 1 ? 'is' : 'are'} underway. It goes on without you, so you can close this page.`,
    refused > 0 &&
      `${formatCount(refused)} ${refused === 1 ? 'was' : 'were'} refused by the payment company, and ${refused === 1 ? 'needs' : 'need'} you.`,
  ];
  return sentences.filter(Boolean).join(' ');
};
