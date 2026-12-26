import { plural } from '@kataar/shared';
import { REPORT_ANSWER, type ReportAnswer } from '@/common/constants/trust.js';
import { ANSWER_US, amountPaid, dayOf, eventPageOf, letter } from '@/worker/domain/mails/letter.js';
import type { Letter, MailContext } from '@/worker/types/domain.js';

export const holderShouldWait = ({
  web,
  store,
  event,
  holder,
  hasAccount,
}: MailContext): Letter | null => {
  if (!event?.stoppedBecause || !holder) {
    return null;
  }
  return letter(`Please read this before you go to ${event.name}`, [
    `We have stopped the sales of ${event.name} on ${dayOf(event)}, because something about it has to be checked. We do not know yet how it ends, and we will not guess.`,
    hasAccount
      ? [
          `Your ${ticketsStay(holder)} in My tickets: ${web}/tickets`,
          ...(holder.totalMinor > 0
            ? [
                `The ${amountPaid(holder)} you paid is not paid out to the organizer while we check.`,
              ]
            : []),
        ].join('\n')
      : `You have ${plural(holder.tickets, 'ticket')} from the box office of ${store.name}.`,
    'We write again within 48 hours, or earlier when we know. Please do not travel before that.',
    ANSWER_US,
  ]);
};

export const holderCanGo = ({ web, event, holder, hasAccount }: MailContext): Letter | null => {
  if (!event || event.stoppedBecause || !holder) {
    return null;
  }
  return letter(`${event.name} goes ahead`, [
    `Everything is in order, and your ${holder.tickets === 1 ? 'ticket is' : 'tickets are'} valid. See you there, ${dayOf(event)}, ${event.venue}.`,
    ...(hasAccount ? [`My tickets: ${web}/tickets`] : []),
  ]);
};

export const placesAreBack = (context: MailContext): Letter | null => {
  const { web, store, event, holder, waiter } = context;
  if (!event?.onSale || !waiter || holder) {
    return null;
  }
  return letter(`Tickets are back: ${event.name}`, [
    `You asked us to tell you. ${waiter.places === 1 ? 'One place is' : `${waiter.places} places are`} free right now: ${eventPageOf(context)}`,
    `${event.name}, ${dayOf(event)}, ${event.venue}, by ${store.name}`,
    `We cannot hold ${waiter.places === 1 ? 'it' : 'them'} for you, and others see the same page. If you are too late, we write again when more come back, at most once a day.`,
    `No more of these for this event: ${web}/tickets/stop#${waiter.stopCode}`,
  ]);
};

export const reportIsAnswered = ({ event, report }: MailContext): Letter | null => {
  if (!event || !report?.answer) {
    return null;
  }
  return letter(`Your report about ${event.name}`, [answerTo(report.answer, report.answerText)]);
};

const ticketsStay = ({ tickets }: { tickets: number }) =>
  tickets === 1 ? 'ticket stays' : `${tickets} tickets stay`;

const answerTo = (answer: ReportAnswer, words: string | null): string => {
  const more = words ? ` ${words}` : '';
  switch (answer) {
    case REPORT_ANSWER.CORRECTED:
      return `You were right, and it is corrected now.${more} Thank you for telling us.`;
    case REPORT_ANSWER.OFF_EXPLORE:
      return `We have taken this event off Explore while we settle it with the organizer.${more} Thank you for telling us.`;
    case REPORT_ANSWER.STOPPED:
      return `We have stopped the sales of this event.${more} If you have a ticket, a separate email tells you what happens now.`;
    case REPORT_ANSWER.NOTHING_FOUND:
      return `We looked at it, and found nothing wrong.${more} If you know more, answer this email.`;
    case REPORT_ANSWER.NOT_OURS:
      return `We cannot settle this between you and the organizer.${more}`;
  }
};
