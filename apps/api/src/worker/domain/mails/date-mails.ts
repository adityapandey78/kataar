import { plural } from '@kataar/shared';
import { dayAndMonth, isSameMoment } from '@/common/helpers/dates.js';
import { amountPaid, contactOrganizerLine, letter } from '@/worker/domain/mails/letter.js';
import { formatDateTime, whenLines } from '@/worker/domain/words.js';
import type { Letter, MailContext } from '@/worker/types/domain.js';

/** Of two moves that follow each other closely, both mails tell the date that counts now. */
export const holderHasNewDate = (context: MailContext): Letter | null => {
  const { web, store, event, hasAccount, hasPass, move } = context;
  if (!event || !move || isSameMoment(move.startsAtBefore, event.startsAt)) {
    return null;
  }
  const { holder, startsAtBefore } = move;
  if (!holder && !hasPass) {
    return null;
  }
  const { timezone } = event;
  const day = (at: Date) =>
    new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: timezone }).format(at);
  const isSameDay = day(startsAtBefore) === day(event.startsAt);
  const whereToSee = hasAccount ? `: ${web}/tickets` : '.';
  const stillValid = holder
    ? `Your ${holder.tickets === 1 ? 'ticket is' : `${holder.tickets} tickets are`} good for the new date. You do not need to do anything${whereToSee}`
    : 'Your pass is good for the new date too. You do not need to do anything.';
  return letter(`${event.name} ${isSameDay ? 'starts at a new time' : 'has a new date'}`, [
    `${store.name} has moved ${event.name}.`,
    `It was: ${formatDateTime(startsAtBefore, timezone)}\nIt is now: ${whenLines(event).join('\n')}\n${event.venue}`,
    // Kataar has stopped it since. Another mail says so, and this one must not send anybody there
    event.stoppedBecause === null
      ? stillValid
      : 'We have stopped its sales meanwhile, because something about it has to be checked. Please do not travel before we write to you about that.',
    `Can you not come then? ${returnInstructions(context, move)}`,
    `Is it in your calendar? An entry does not move by itself. Add it again, and it takes the place of the old one: ${web}/${store.slug}/events/${event.id}/calendar.ics`,
    `${store.name}, through Kataar`,
  ]);
};

const returnInstructions = (
  context: MailContext,
  { holder, returnable, returnBy }: NonNullable<MailContext['move']>,
): string => {
  if (!holder || !returnable) {
    return contactOrganizerLine(context);
  }
  const { tickets, totalMinor } = returnable;
  const others = holder.tickets - tickets;
  const what =
    others > 0 ? plural(tickets, 'ticket') : `your ${tickets === 1 ? 'ticket' : 'tickets'}`;
  const back =
    totalMinor > 0
      ? `you get all of your ${amountPaid(returnable)} back`
      : 'others can come instead';
  return `Give ${what} back in My tickets by ${formatDateTime(returnBy, context.event!.timezone)}, and ${back}.${others > 0 ? ` You paid ${context.store.name} for ${plural(others, 'ticket')} more. ${contactOrganizerLine(context)}` : ''}`;
};

/** For those with a pass. Whoever had a ticket for this date reads it beside the money that they get back. */
export const passLosesOneDate = (context: MailContext): Letter | null => {
  const { web, store, event, hasAccount, hasPass, holder } = context;
  if (!event?.cancelled || !hasPass || holder) {
    return null;
  }
  return letter(`${event.name} on ${dayAndMonth(event)} is cancelled`, [
    `${store.name} has called off this one date, so please do not go there:\n${formatDateTime(event.startsAt, event.timezone)}\n${event.venue}`,
    `Your pass is good for all the other dates. You do not need to do anything${hasAccount ? `: ${web}/tickets` : '.'}`,
    `Nothing is paid back for one date by itself. Is there something to settle? ${contactOrganizerLine(context)}`,
    `${store.name}, through Kataar`,
  ]);
};
