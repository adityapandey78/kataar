import { type EventType, REPORT_REASON, type ReportReason, TYPE_NAMES } from '@kataar/shared';
import { MAIL_KIND, type MailKind } from '@/common/constants/mails.js';
import {
  ORGANIZER_CHECK_STATE,
  type OrganizerCheckState,
  REPORT_ANSWER,
  type ReportAnswer,
} from '@/common/constants/trust.js';
import { dayAndMonth, formatMoney, inFull, whenLines } from '@/worker/domain/words.js';

/** What a mail about Explore, a report, stopped sales or places that came back is written from, as it is at this moment. */
export interface Told {
  /** Where the storefront is, without a slash at its end. */
  web: string;
  store: { name: string; slug: string };
  /** Null: the organizer has not said who they are. */
  seller: { legalName: string; phone: string | null; email: string } | null;
  check: { state: OrganizerCheckState; reason: string | null } | null;
  event: {
    id: string;
    name: string;
    type: EventType | null;
    startsAt: Date;
    endsAt: Date | null;
    doorsAt: Date | null;
    timezone: string;
    venue: string;
    onSale: boolean;
    takenOffBecause: string | null;
    stoppedBecause: string | null;
    /** Its organizer has called it off. */
    cancelled: boolean;
  } | null;
  /** What the event shows that moves, for whoever has to look at it. Greetings of performers only once buyers see them. */
  videos: { ofEvent: boolean; greetings: { id: string; performer: string }[] };
  /** What this person has for the event. Of one that is cancelled, what they had when that happened. */
  holder: Tickets | null;
  /** Without one they bought at the box office: they paid there, and have no page of ours with their tickets. */
  hasAccount: boolean;
  /** They have a ticket for all dates of its series. */
  hasPass: boolean;
  /** Null for everybody who is not waiting, and once the places are gone again. */
  waiter: { places: number; stopCode: string } | null;
  /** The new date that this mail is about. The event itself says which one it is by now. */
  move: {
    startsAtBefore: Date;
    /** What they had begun to buy before the move. */
    holder: Tickets | null;
    /** What of it they can give back themselves, until `returnBy`. Not what they paid to the organizer: only the organizer can send that back. */
    returnable: Tickets | null;
    returnBy: Date;
  } | null;
  report: {
    id: string;
    reason: ReportReason;
    details: string | null;
    email: string | null;
    answer: ReportAnswer | null;
    answerText: string | null;
  } | null;
}

interface Tickets {
  tickets: number;
  totalMinor: number;
  currency: string;
}

export interface Letter {
  subject: string;
  text: string;
}

const ANSWER_US = 'Questions? Answer this email. A person reads it.';

/** Null when it does not hold any more: whoever decided has decided again since. */
export const trustMail = (kind: MailKind, told: Told): Letter | null => {
  const { web, store, seller, check, event, videos, holder, hasAccount, waiter, report } = told;
  const page = event ? `${web}/${store.slug}/events/${event.id}` : '';
  // Its sales and its tickets have ended, and its buyers know that from another mail
  if (
    event?.cancelled &&
    kind !== MAIL_KIND.HOLDER_DATE_CANCELLED &&
    /^(event|holder)\./.test(kind)
  ) {
    return null;
  }
  switch (kind) {
    case MAIL_KIND.STORE_CHECKING:
      if (!event || check?.state !== ORGANIZER_CHECK_STATE.WAITING) {
        return null;
      }
      return letter('We are checking your store', [
        `${event.name} is on sale, and your link works: ${page}`,
        'Before Explore shows an organizer, a person here takes a look. You hear from us within a working day.',
        seller
          ? `${seller.phone ? `We may call ${seller.phone}, so please pick up.` : 'We write to you if we need to know more.'} Until then, share your link. Nothing about your sales waits for us.`
          : `One thing is missing for that: tell buyers who sells, in your settings: ${web}/dashboard/settings. Until then, share your link. Nothing about your sales waits for us.`,
        ANSWER_US,
      ]);
    case MAIL_KIND.STORE_APPROVED:
      if (check?.state !== ORGANIZER_CHECK_STATE.APPROVED) {
        return null;
      }
      return letter('You are on Explore', [
        `${store.name} is checked, once and for all your events. Each of them shows on Explore as long as it is on sale: ${web}/explore`,
        'A poster, an address and a few words about the event bring you more people.',
        ANSWER_US,
      ]);
    case MAIL_KIND.STORE_NOT_YET:
      if (check?.state !== ORGANIZER_CHECK_STATE.NOT_YET || !check.reason) {
        return null;
      }
      return letter('Not on Explore yet: one thing is missing', [
        `We could not finish checking ${store.name}. ${check.reason}`,
        'Answer this email once that is done, and we look again within a working day. You can go on selling with your link meanwhile.',
        ANSWER_US,
      ]);
    case MAIL_KIND.EVENT_TAKEN_OFF:
      if (!event?.takenOffBecause) {
        return null;
      }
      return letter(`${event.name} is off Explore for now`, [
        `We took ${event.name} off Explore. ${event.takenOffBecause}`,
        `Your link still works${event.onSale ? ', tickets are still on sale' : ''}, and tickets sold stay valid. Do you see it differently? Answer this email and tell us why.`,
        ANSWER_US,
      ]);
    case MAIL_KIND.EVENT_BACK_ON:
      if (!event || event.takenOffBecause) {
        return null;
      }
      return letter(`${event.name} is back on Explore`, [
        `We are done, and nothing of ours keeps ${event.name} off Explore any more: ${page}`,
        'Thank you for your patience.',
        ANSWER_US,
      ]);
    case MAIL_KIND.EVENT_STOPPED:
      if (!event?.stoppedBecause) {
        return null;
      }
      return letter(`We have stopped the sales of ${event.name}`, [
        `Nobody can buy tickets for ${event.name} for now. ${event.stoppedBecause}`,
        'Tickets sold stay as they are. The money of this event is not paid out until this is settled.',
        'Answer this email and tell us what we should know. If everything is in order, sales open again on the same day.',
      ]);
    case MAIL_KIND.EVENT_OPEN_AGAIN:
      if (!event || event.stoppedBecause) {
        return null;
      }
      return letter(
        event.onSale ? `${event.name} is on sale again` : `We are done with ${event.name}`,
        [
          `We are done, and everything is in order. ${event.onSale ? 'Sales are open again' : 'Sales are closed, as they were before'}, and payouts run as usual. We are sorry for the stop.`,
          ANSWER_US,
        ],
      );
    case MAIL_KIND.EVENT_MOVED:
      if (!event?.type) {
        return null;
      }
      return letter(`We moved ${event.name} to ${TYPE_NAMES[event.type].many}`, [
        `People look for it there. Nothing else has changed. If that is wrong, change it back under "What it is": ${web}/dashboard/shows/${event.id}`,
        ANSWER_US,
      ]);
    case MAIL_KIND.HOLDER_STOPPED:
      if (!event?.stoppedBecause || !holder) {
        return null;
      }
      return letter(`Please read this before you go to ${event.name}`, [
        `We have stopped the sales of ${event.name} on ${dayOf(event)}, because something about it has to be checked. We do not know yet how it ends, and we will not guess.`,
        hasAccount
          ? [
              `Your ${ticketsOf(holder)} in My tickets: ${web}/tickets`,
              ...(holder.totalMinor > 0
                ? [`The ${paid(holder)} you paid is not paid out to the organizer while we check.`]
                : []),
            ].join('\n')
          : `You have ${ticketsOf(holder)} from the box office of ${store.name}.`,
        'We write again within 48 hours, or earlier when we know. Please do not travel before that.',
        ANSWER_US,
      ]);
    case MAIL_KIND.HOLDER_GOES_AHEAD:
      if (!event || event.stoppedBecause || !holder) {
        return null;
      }
      return letter(`${event.name} goes ahead`, [
        `Everything is in order, and your ${holder.tickets === 1 ? 'ticket is' : 'tickets are'} valid. See you there, ${dayOf(event)}, ${event.venue}.`,
        ...(hasAccount ? [`My tickets: ${web}/tickets`] : []),
      ]);
    case MAIL_KIND.HOLDER_MOVED:
      return newDate(told);
    case MAIL_KIND.HOLDER_DATE_CANCELLED:
      return oneDateOff(told);
    case MAIL_KIND.WAITER_PLACES_BACK:
      if (!event?.onSale || !waiter || holder) {
        return null;
      }
      return letter(`Tickets are back: ${event.name}`, [
        `You asked us to tell you. ${waiter.places === 1 ? 'One place is' : `${waiter.places} places are`} free right now: ${page}`,
        `${event.name}, ${dayOf(event)}, ${event.venue}, by ${store.name}`,
        `We cannot hold ${waiter.places === 1 ? 'it' : 'them'} for you, and others see the same page. If you are too late, we write again when more come back, at most once a day.`,
        `No more of these for this event: ${web}/tickets/stop#${waiter.stopCode}`,
      ]);
    case MAIL_KIND.REPORT_ANSWERED:
      if (!event || !report?.answer) {
        return null;
      }
      return letter(`Your report about ${event.name}`, [
        answerTo(report.answer, report.answerText),
      ]);
    case MAIL_KIND.KATAAR_STORE_WAITING:
      if (!event || check?.state !== ORGANIZER_CHECK_STATE.WAITING) {
        return null;
      }
      return letter(`Waits for a check: ${store.name}`, [
        `${store.name}: ${web}/${store.slug}`,
        seller
          ? contactOf(seller)
          : 'They have not said who they are yet, so they cannot be approved.',
        `First event: ${event.name}, ${dayOf(event)}, ${event.venue}\n${page}`,
        `pnpm operator approve ${store.slug}\npnpm operator not-yet ${store.slug} "Why, in a sentence they read"`,
      ]);
    case MAIL_KIND.KATAAR_STORE_CHANGED:
      if (check?.state !== ORGANIZER_CHECK_STATE.APPROVED || !seller) {
        return null;
      }
      return letter(`Not the same any more: ${store.name}`, [
        `${store.name} has changed its name, its legal name or its phone number since we said yes: ${web}/${store.slug}`,
        contactOf(seller),
        `Are they still who we checked? If not:\npnpm operator not-yet ${store.slug} "Why, in a sentence they read"`,
      ]);
    case MAIL_KIND.KATAAR_REPORT:
      if (!event || !report || report.answer) {
        return null;
      }
      return letter(`Report: ${event.name}`, [
        `${REASONS[report.reason]}\n${report.email ? `They want an answer: ${report.email}` : 'They want no answer.'}`,
        report.details ? `They wrote: ${report.details}` : 'They wrote nothing more.',
        `${event.name}, ${dayOf(event)}, ${event.venue}, by ${store.name}\n${page}`,
        ...(videos.ofEvent || videos.greetings.length > 0 ? [takeDowns(event.id, videos)] : []),
        `pnpm operator off-explore ${event.id} "Why"\npnpm operator stop ${event.id} "Why"\npnpm operator answer ${report.id} nothing_found "Why"`,
      ]);
  }
};

/** Of two moves that follow each other closely, both mails tell the date that counts now. */
const newDate = (told: Told): Letter | null => {
  const { web, store, event, hasAccount, hasPass, move } = told;
  if (!event || !move || move.startsAtBefore.getTime() === event.startsAt.getTime()) {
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
  const mine = hasAccount ? `: ${web}/tickets` : '.';
  const good = holder
    ? `Your ${holder.tickets === 1 ? 'ticket is' : `${holder.tickets} tickets are`} good for the new date. You do not need to do anything${mine}`
    : 'Your pass is good for the new date too. You do not need to do anything.';
  return letter(`${event.name} ${isSameDay ? 'starts at a new time' : 'has a new date'}`, [
    `${store.name} has moved ${event.name}.`,
    `It was: ${inFull(startsAtBefore, timezone)}\nIt is now: ${whenLines(event).join('\n')}\n${event.venue}`,
    // Kataar has stopped it since. Another mail says so, and this one must not send anybody there
    event.stoppedBecause === null
      ? good
      : 'We have stopped its sales meanwhile, because something about it has to be checked. Please do not travel before we write to you about that.',
    `Can you not come then? ${wayOut(told, move)}`,
    `Is it in your calendar? An entry does not move by itself. Add it again, and it takes the place of the old one: ${web}/${store.slug}/events/${event.id}/calendar.ics`,
    `${store.name}, through Kataar`,
  ]);
};

const wayOut = (
  told: Told,
  { holder, returnable, returnBy }: NonNullable<Told['move']>,
): string => {
  if (!holder || !returnable) {
    return askThem(told);
  }
  const { tickets, totalMinor } = returnable;
  const others = holder.tickets - tickets;
  const what = others > 0 ? plural(tickets) : `your ${tickets === 1 ? 'ticket' : 'tickets'}`;
  const back =
    totalMinor > 0 ? `you get all of your ${paid(returnable)} back` : 'others can come instead';
  return `Give ${what} back in My tickets by ${inFull(returnBy, told.event!.timezone)}, and ${back}.${others > 0 ? ` You paid ${told.store.name} for ${plural(others)} more. ${askThem(told)}` : ''}`;
};

/** For those with a pass. Whoever had a ticket for this date reads it beside the money that they get back. */
const oneDateOff = (told: Told): Letter | null => {
  const { web, store, event, hasAccount, hasPass, holder } = told;
  if (!event?.cancelled || !hasPass || holder) {
    return null;
  }
  return letter(`${event.name} on ${dayAndMonth(event)} is cancelled`, [
    `${store.name} has called off this one date, so please do not go there:\n${inFull(event.startsAt, event.timezone)}\n${event.venue}`,
    `Your pass is good for all the other dates. You do not need to do anything${hasAccount ? `: ${web}/tickets` : '.'}`,
    `Nothing is paid back for one date by itself. Is there something to settle? ${askThem(told)}`,
    `${store.name}, through Kataar`,
  ]);
};

const plural = (tickets: number) => (tickets === 1 ? '1 ticket' : `${tickets} tickets`);
const askThem = ({ store, seller }: Told) =>
  `Ask ${store.name}${seller ? `: ${seller.email}` : ''}.`;
const contactOf = ({ legalName, phone, email }: NonNullable<Told['seller']>) =>
  [legalName, phone ?? 'No phone number', email].join('\n');
const letter = (subject: string, paragraphs: string[]): Letter => ({
  subject,
  text: paragraphs.join('\n\n'),
});

/** What it shows, each with the way to take it down. */
const takeDowns = (eventId: string, { ofEvent, greetings }: Told['videos']): string =>
  [
    ...(ofEvent ? [`It shows a video:\npnpm operator take-video ${eventId}`] : []),
    ...greetings.map(
      ({ id, performer }) =>
        `It shows a greeting from ${performer}:\npnpm operator take-greeting ${eventId} ${id}`,
    ),
  ].join('\n');

const REASONS: Record<ReportReason, string> = {
  [REPORT_REASON.NOT_REAL]: 'It is not real.',
  [REPORT_REASON.WRONG_DETAILS]: 'The details are wrong.',
  [REPORT_REASON.MY_WORK]: 'It uses their picture or name.',
  [REPORT_REASON.NOT_ALLOWED]: 'It is not allowed or not safe.',
  [REPORT_REASON.WRONG_CATEGORY]: 'It is in the wrong category.',
};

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

const dayOf = ({ startsAt, timezone }: { startsAt: Date; timezone: string }) =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: timezone }).format(startsAt);
const ticketsOf = ({ tickets }: { tickets: number }) =>
  tickets === 1 ? 'ticket stays' : `${tickets} tickets stay`;
const paid = ({ totalMinor, currency }: { totalMinor: number; currency: string }) =>
  formatMoney(totalMinor, currency);
