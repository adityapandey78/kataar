import { type EventType, type ReportReason, TYPE_NAMES } from '@kataar/shared';
import type { MailKind } from '@/common/constants/mails.js';
import type { OrganizerCheckState, ReportAnswer } from '@/common/constants/trust.js';
import { formatMoney } from '@/worker/domain/words.js';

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
  /** What this person has for the event. */
  holder: { tickets: number; totalMinor: number; currency: string } | null;
  /** Null for everybody who is not waiting, and once the places are gone again. */
  waiter: { places: number; stopCode: string } | null;
  report: { id: string; reason: ReportReason; details: string | null; email: string | null; answer: ReportAnswer | null; answerText: string | null } | null;
}

export interface Letter {
  subject: string;
  text: string;
}

const ANSWER_US = 'Questions? Answer this email. A person reads it.';

/** Null when it does not hold any more: whoever decided has decided again since. */
export function trustMail(kind: MailKind, told: Told): Letter | null {
  const { web, store, seller, check, event, videos, holder, waiter, report } = told;
  const page = event ? `${web}/${store.slug}/events/${event.id}` : '';
  // Its sales and its tickets have ended, and its buyers know that from another mail
  if (event?.cancelled && /^(event|holder)\./.test(kind)) return null;
  switch (kind) {
    case 'store.checking':
      if (!event || check?.state !== 'waiting') return null;
      return letter('We are checking your store', [
        `${event.name} is on sale, and your link works: ${page}`,
        'Before Explore shows an organizer, a person here takes a look. You hear from us within a working day.',
        seller
          ? `${seller.phone ? `We may call ${seller.phone}, so please pick up.` : 'We write to you if we need to know more.'} Until then, share your link. Nothing about your sales waits for us.`
          : `One thing is missing for that: tell buyers who sells, in your settings: ${web}/dashboard/settings. Until then, share your link. Nothing about your sales waits for us.`,
        ANSWER_US,
      ]);
    case 'store.approved':
      if (check?.state !== 'approved') return null;
      return letter('You are on Explore', [
        `${store.name} is checked, once and for all your events. Each of them shows on Explore as long as it is on sale: ${web}/explore`,
        'A poster, an address and a few words about the event bring you more people.',
        ANSWER_US,
      ]);
    case 'store.not_yet':
      if (check?.state !== 'not_yet' || !check.reason) return null;
      return letter('Not on Explore yet: one thing is missing', [
        `We could not finish checking ${store.name}. ${check.reason}`,
        'Answer this email once that is done, and we look again within a working day. You can go on selling with your link meanwhile.',
        ANSWER_US,
      ]);
    case 'event.taken_off':
      if (!event?.takenOffBecause) return null;
      return letter(`${event.name} is off Explore for now`, [
        `We took ${event.name} off Explore. ${event.takenOffBecause}`,
        `Your link still works${event.onSale ? ', tickets are still on sale' : ''}, and tickets sold stay valid. Do you see it differently? Answer this email and tell us why.`,
        ANSWER_US,
      ]);
    case 'event.back_on':
      if (!event || event.takenOffBecause) return null;
      return letter(`${event.name} is back on Explore`, [`We are done, and nothing of ours keeps ${event.name} off Explore any more: ${page}`, 'Thank you for your patience.', ANSWER_US]);
    case 'event.stopped':
      if (!event?.stoppedBecause) return null;
      return letter(`We have stopped the sales of ${event.name}`, [
        `Nobody can buy tickets for ${event.name} for now. ${event.stoppedBecause}`,
        'Tickets sold stay as they are. The money of this event is not paid out until this is settled.',
        'Answer this email and tell us what we should know. If everything is in order, sales open again on the same day.',
      ]);
    case 'event.open_again':
      if (!event || event.stoppedBecause) return null;
      return letter(event.onSale ? `${event.name} is on sale again` : `We are done with ${event.name}`, [
        `We are done, and everything is in order. ${event.onSale ? 'Sales are open again' : 'Sales are closed, as they were before'}, and payouts run as usual. We are sorry for the stop.`,
        ANSWER_US,
      ]);
    case 'event.moved':
      if (!event?.type) return null;
      return letter(`We moved ${event.name} to ${TYPE_NAMES[event.type].many}`, [
        `People look for it there. Nothing else has changed. If that is wrong, change it back under "What it is": ${web}/dashboard/shows/${event.id}`,
        ANSWER_US,
      ]);
    case 'holder.stopped':
      if (!event?.stoppedBecause || !holder) return null;
      return letter(`Please read this before you go to ${event.name}`, [
        `We have stopped the sales of ${event.name} on ${dayOf(event)}, because something about it has to be checked. We do not know yet how it ends, and we will not guess.`,
        [`Your ${ticketsOf(holder)} in My tickets: ${web}/tickets`, ...(holder.totalMinor > 0 ? [`The ${paid(holder)} you paid is not paid out to the organizer while we check.`] : [])].join('\n'),
        'We write again within 48 hours, or earlier when we know. Please do not travel before that.',
        ANSWER_US,
      ]);
    case 'holder.goes_ahead':
      if (!event || event.stoppedBecause || !holder) return null;
      return letter(`${event.name} goes ahead`, [`Everything is in order, and your ${holder.tickets === 1 ? 'ticket is' : 'tickets are'} valid. See you there, ${dayOf(event)}, ${event.venue}.`, `My tickets: ${web}/tickets`]);
    case 'waiter.places_back':
      if (!event?.onSale || !waiter || holder) return null;
      return letter(`Tickets are back: ${event.name}`, [
        `You asked us to tell you. ${waiter.places === 1 ? 'One place is' : `${waiter.places} places are`} free right now: ${page}`,
        `${event.name}, ${dayOf(event)}, ${event.venue}, by ${store.name}`,
        `We cannot hold ${waiter.places === 1 ? 'it' : 'them'} for you, and others see the same page. If you are too late, we write again when more come back, at most once a day.`,
        `No more of these for this event: ${web}/tickets/stop#${waiter.stopCode}`,
      ]);
    case 'report.answered':
      if (!event || !report?.answer) return null;
      return letter(`Your report about ${event.name}`, [answerTo(report.answer, report.answerText)]);
    case 'kataar.store_waiting':
      if (!event || check?.state !== 'waiting') return null;
      return letter(`Waits for a check: ${store.name}`, [
        `${store.name}: ${web}/${store.slug}`,
        seller ? contactOf(seller) : 'They have not said who they are yet, so they cannot be approved.',
        `First event: ${event.name}, ${dayOf(event)}, ${event.venue}\n${page}`,
        `pnpm operator approve ${store.slug}\npnpm operator not-yet ${store.slug} "Why, in a sentence they read"`,
      ]);
    case 'kataar.store_changed':
      if (check?.state !== 'approved' || !seller) return null;
      return letter(`Not the same any more: ${store.name}`, [
        `${store.name} has changed its name, its legal name or its phone number since we said yes: ${web}/${store.slug}`,
        contactOf(seller),
        `Are they still who we checked? If not:\npnpm operator not-yet ${store.slug} "Why, in a sentence they read"`,
      ]);
    case 'kataar.report':
      if (!event || !report || report.answer) return null;
      return letter(`Report: ${event.name}`, [
        `${REASONS[report.reason]}\n${report.email ? `They want an answer: ${report.email}` : 'They want no answer.'}`,
        report.details ? `They wrote: ${report.details}` : 'They wrote nothing more.',
        `${event.name}, ${dayOf(event)}, ${event.venue}, by ${store.name}\n${page}`,
        ...(videos.ofEvent || videos.greetings.length > 0 ? [takeDowns(event.id, videos)] : []),
        `pnpm operator off-explore ${event.id} "Why"\npnpm operator stop ${event.id} "Why"\npnpm operator answer ${report.id} nothing_found "Why"`,
      ]);
  }
}

const contactOf = ({ legalName, phone, email }: NonNullable<Told['seller']>) => [legalName, phone ?? 'No phone number', email].join('\n');
const letter = (subject: string, paragraphs: string[]): Letter => ({ subject, text: paragraphs.join('\n\n') });

/** What it shows, each with the way to take it down. */
const takeDowns = (eventId: string, { ofEvent, greetings }: Told['videos']): string =>
  [
    ...(ofEvent ? [`It shows a video:\npnpm operator take-video ${eventId}`] : []),
    ...greetings.map(({ id, performer }) => `It shows a greeting from ${performer}:\npnpm operator take-greeting ${eventId} ${id}`),
  ].join('\n');

const REASONS: Record<ReportReason, string> = {
  not_real: 'It is not real.',
  wrong_details: 'The details are wrong.',
  my_work: 'It uses their picture or name.',
  not_allowed: 'It is not allowed or not safe.',
  wrong_category: 'It is in the wrong category.',
};

function answerTo(answer: ReportAnswer, words: string | null): string {
  const more = words ? ` ${words}` : '';
  switch (answer) {
    case 'corrected':
      return `You were right, and it is corrected now.${more} Thank you for telling us.`;
    case 'off_explore':
      return `We have taken this event off Explore while we settle it with the organizer.${more} Thank you for telling us.`;
    case 'stopped':
      return `We have stopped the sales of this event.${more} If you have a ticket, a separate email tells you what happens now.`;
    case 'nothing_found':
      return `We looked at it, and found nothing wrong.${more} If you know more, answer this email.`;
    case 'not_ours':
      return `We cannot settle this between you and the organizer.${more}`;
  }
}

const dayOf = ({ startsAt, timezone }: { startsAt: Date; timezone: string }) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: timezone }).format(startsAt);
const ticketsOf = ({ tickets }: { tickets: number }) => (tickets === 1 ? 'ticket stays' : `${tickets} tickets stay`);
const paid = ({ totalMinor, currency }: { totalMinor: number; currency: string }) => formatMoney(totalMinor, currency);
